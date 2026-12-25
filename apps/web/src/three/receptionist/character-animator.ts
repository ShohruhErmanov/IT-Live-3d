import {
  AnimationMixer,
  LoopOnce,
  LoopRepeat,
  MathUtils,
  Mesh,
  Quaternion,
  type AnimationAction,
  type AnimationClip,
  type Object3D,
} from 'three';
import type { CharacterAnimationId } from '@itla/shared-types';
import type { GuideClip } from '../guide/guide';
import {
  BLINK_MORPHS,
  CLIP_FALLBACK,
  EXPRESSION_MORPHS,
  HEAD_BONE,
  LOOPING_CLIPS,
  MOUTH_MORPHS,
  REQUIRED_CLIP,
  STAIR_CLIP,
  TURNING_CLIP,
  VISEME_MORPHS,
  WALK_CLIP_SPEED,
  characterClipName,
} from '@itla/scene-config';
import type { MouthShape } from '../../features/receptionist/voice/mouth-shape';

const FADE_S = 0.3;
const BLINK_S = 0.14;
const MAX_HEAD_TURN = MathUtils.degToRad(50);
/** Full deflection of a mouth shape is a shout. Shapes overlap, therefore each stays well below 1. */
const VISEME_STRENGTH = { open: 0.55, wide: 0.45, round: 0.7, hiss: 0.6 } as const;

interface Morph {
  influences: number[];
  index: number;
}

type Step = Exclude<GuideClip, 'idle'>;
const STEP_CLIPS: Record<Step, string> = {
  walking: characterClipName('walking'),
  turning: TURNING_CLIP,
  climbing: STAIR_CLIP.climbing.name,
  descending: STAIR_CLIP.descending.name,
};
/** Setting off and stopping; shorter than between two gestures, so that no shoe slides for long. */
const STEP_FADE_S = 0.2;

export interface Expression {
  /** 0–1 */
  smile: number;
  attention: number;
}

/**
 * Plays the clips a model really has. Everything optional (gestures, mouth, eyelids, head) is looked up once; what the
 * model lacks is left out and never imitated.
 */
export class CharacterAnimator {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<CharacterAnimationId, AnimationAction>();
  private readonly steps = new Map<Step, AnimationAction>();
  private readonly visemes: { shape: keyof MouthShape; morphs: Morph[] }[];
  /** Only for a model without visemes: one shape that opens with the loudness. */
  private readonly jaw: Morph[];
  private readonly eyelids: Morph[];
  private readonly smile: Morph[];
  private readonly attention: Morph[];
  private readonly head: Object3D | undefined;
  private current: AnimationAction | null = null;
  private currentId: CharacterAnimationId | null = null;
  private wanted: CharacterAnimationId | null = null;
  private gestureOver = false;
  private nextBlink = 2;
  private time = 0;
  private headTurn = 0;
  /** Head as the clip left it. The mixer does not write values that did not change, so the turn is taken back first. */
  private readonly headPose = new Quaternion();

  constructor(
    private readonly root: Object3D,
    clips: readonly AnimationClip[],
  ) {
    this.mixer = new AnimationMixer(root);
    for (const id of Object.keys(CLIP_FALLBACK) as CharacterAnimationId[]) {
      const clip = clips.find((c) => c.name === characterClipName(id));
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      const loops = LOOPING_CLIPS.includes(id);
      action.setLoop(loops ? LoopRepeat : LoopOnce, loops ? Infinity : 1);
      action.clampWhenFinished = !loops;
      this.actions.set(id, action);
    }
    for (const [step, name] of Object.entries(STEP_CLIPS)) {
      const clip = clips.find((c) => c.name === name);
      // The walk is also one of the ordinary animations; a copy keeps their speeds apart.
      if (clip) this.steps.set(step as Step, this.mixer.clipAction(clip.clone()));
    }
    if (!this.actions.has(REQUIRED_CLIP))
      throw new Error(`The model has no clip ${characterClipName(REQUIRED_CLIP)}`);
    this.mixer.addEventListener('finished', ({ action }) => {
      if (action === this.current) this.gestureOver = true;
    });
    const visemes = Object.entries(VISEME_MORPHS).map(([shape, name]) => ({
      shape: shape as keyof MouthShape,
      morphs: this.findMorphs([name]),
    }));
    this.visemes = visemes.every(({ morphs }) => morphs.length > 0) ? visemes : [];
    const jawName = MOUTH_MORPHS.find((name) => this.findMorphs([name]).length > 0);
    this.jaw = this.visemes.length === 0 && jawName ? this.findMorphs([jawName]) : [];
    this.eyelids = this.findMorphs(BLINK_MORPHS);
    this.smile = this.findMorphs(EXPRESSION_MORPHS.smile);
    this.attention = this.findMorphs(EXPRESSION_MORPHS.attention);
    this.head = root.getObjectByName(HEAD_BONE);
    if (this.head) this.headPose.copy(this.head.quaternion);
    this.play(REQUIRED_CLIP);
  }

  get canMoveMouth(): boolean {
    return this.visemes.length > 0 || this.jaw.length > 0;
  }

  /**
   * Cross-fades to an animation, or to the closest one the model has. May be called every frame: a gesture plays once
   * and is followed by `then` until something else is wanted.
   */
  play(wanted: CharacterAnimationId, then: CharacterAnimationId = REQUIRED_CLIP): CharacterAnimationId {
    if (wanted !== this.wanted) {
      this.wanted = wanted;
      this.gestureOver = false;
    }
    let id = this.gestureOver ? then : wanted;
    while (!this.actions.has(id)) id = CLIP_FALLBACK[id];
    if (id === this.currentId) return id;
    this.fadeTo(this.actions.get(id)!, FADE_S);
    this.currentId = id;
    return id;
  }

  /**
   * Steps in place of a gesture; the gesture that was wanted meanwhile follows when she stands again. False = the model
   * cannot walk.
   *
   * @param speed metres per second along the floor
   * @param phase share of the cycle, where the shoes have to meet the treads of the stairs
   */
  step(clip: Step, speed: number, phase: number | null): boolean {
    const action = this.steps.get(clip) ?? this.steps.get('walking');
    if (!action) return false;
    if (action !== this.current) {
      this.fadeTo(action, STEP_FADE_S);
      this.currentId = null;
    }
    if (phase !== null) {
      action.timeScale = 0;
      action.time = phase * action.getClip().duration;
    } else action.timeScale = clip === 'turning' ? 1 : speed / WALK_CLIP_SPEED;
    return true;
  }

  private fadeTo(next: AnimationAction, seconds: number): void {
    next.reset().play();
    // Without warping: it would change the speed of the steps that belong to the way.
    if (this.current) this.current.crossFadeTo(next, seconds, false);
    this.current = next;
  }

  /**
   * @param mouth shape for the sound that is heard right now
   * @param visitorAngle direction of the visitor seen from the figure, 0 = straight ahead
   */
  update(dt: number, mouth: MouthShape, visitorAngle: number, expression?: Expression): void {
    this.head?.quaternion.copy(this.headPose);
    this.mixer.update(dt);
    this.time += dt;
    const move = (morphs: Morph[], target: number, speed: number) => {
      for (const { influences, index } of morphs)
        influences[index] = MathUtils.damp(influences[index] ?? 0, MathUtils.clamp(target, 0, 1), speed, dt);
    };
    // The open shape makes room for the others, otherwise the lips would be pulled in two directions.
    const side = Math.max(mouth.wide, mouth.round);
    for (const { shape, morphs } of this.visemes) {
      const amount = shape === 'open' ? mouth.open * (1 - 0.6 * side) : mouth[shape];
      move(morphs, amount * VISEME_STRENGTH[shape], 20);
    }
    move(this.jaw, mouth.open, 18);
    // A smile and a spoken vowel both stretch the lips.
    move(this.smile, (expression?.smile ?? 0) * (1 - 0.7 * mouth.open), 5);
    move(this.attention, expression?.attention ?? 0, 5);
    if (this.time > this.nextBlink + BLINK_S) this.nextBlink = this.time + 2 + Math.random() * 3;
    const closed = Math.max(0, 1 - Math.abs((this.time - this.nextBlink) / (BLINK_S / 2) - 1));
    for (const { influences, index } of this.eyelids)
      influences[index] = this.time >= this.nextBlink ? closed : 0;
    if (this.head) {
      // Somebody behind the figure is not followed: heads do not turn that far.
      const target =
        Math.abs(visitorAngle) > Math.PI / 2
          ? 0
          : MathUtils.clamp(visitorAngle, -MAX_HEAD_TURN, MAX_HEAD_TURN);
      this.headTurn = MathUtils.damp(this.headTurn, target, 5, dt);
      this.headPose.copy(this.head.quaternion);
      this.head.rotateY(this.headTurn);
    }
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
  }

  /** Lashes and teeth are meshes of their own and have to follow the face, so there can be several for one name. */
  private findMorphs(names: readonly string[]): Morph[] {
    const found: Morph[] = [];
    for (const name of names) {
      this.root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        const index = node.morphTargetDictionary?.[name];
        if (index !== undefined && node.morphTargetInfluences) {
          found.push({ influences: node.morphTargetInfluences, index });
        }
      });
    }
    return found;
  }
}
