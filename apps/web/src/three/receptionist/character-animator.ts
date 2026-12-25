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
import {
  BLINK_MORPHS,
  CLIP_FALLBACK,
  EXPRESSION_MORPHS,
  HEAD_BONE,
  LOOPING_CLIPS,
  MOUTH_MORPHS,
  REQUIRED_CLIP,
  VISEME_MORPHS,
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
  private readonly visemes: { shape: keyof MouthShape; morphs: Morph[] }[];
  /** Only for a model without visemes: one shape that opens with the loudness. */
  private readonly jaw: Morph[];
  private readonly eyelids: Morph[];
  private readonly smile: Morph[];
  private readonly attention: Morph[];
  private readonly head: Object3D | undefined;
  private current: CharacterAnimationId | null = null;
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
    if (!this.actions.has(REQUIRED_CLIP))
      throw new Error(`The model has no clip ${characterClipName(REQUIRED_CLIP)}`);
    this.mixer.addEventListener('finished', () => (this.gestureOver = true));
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
    if (id === this.current) return id;
    const next = this.actions.get(id)!.reset().play();
    if (this.current) this.actions.get(this.current)!.crossFadeTo(next, FADE_S, true);
    this.current = id;
    return id;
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
