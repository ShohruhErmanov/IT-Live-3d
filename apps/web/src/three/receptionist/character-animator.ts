import {
  AnimationMixer,
  LoopOnce,
  LoopRepeat,
  MathUtils,
  Mesh,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type AnimationAction,
  type AnimationClip,
  type Object3D,
} from 'three';
import type { CharacterAnimationId } from '@itla/shared-types';
import {
  BLINK_MORPHS,
  CLIP_FALLBACK,
  EXPRESSION_MORPHS,
  LEFT_TOUCH_DOWN,
  LOOK_BONES,
  LOOPING_CLIPS,
  MOUTH_MORPHS,
  REQUIRED_CLIP,
  STAIR_CLIP,
  VISEME_MORPHS,
  WALK_CLIPS,
  characterClipName,
} from '@itla/scene-config';
import type { MouthShape } from '../../features/receptionist/voice/mouth-shape';
import { FootPlanter, type Steps } from './foot-planter';

/** From one gesture to the next. */
const FADE_S = 0.5;
const BLINK_S = 0.14;
/** Turn of the look to the side: chest, neck and head together, or the head alone. */
const MAX_LOOK = { together: MathUtils.degToRad(68), head: MathUtils.degToRad(50) } as const;
/** Spring of the look, 1/s: the head starts and stops softly. */
const LOOK_SPRING = 6.5;
/** Full deflection of a mouth shape is a shout. Shapes overlap, therefore each stays well below 1. */
const VISEME_STRENGTH: Record<keyof MouthShape, number> = {
  open: 0.55,
  half: 0.5,
  wide: 0.45,
  round: 0.7,
  narrow: 0.65,
  hiss: 0.6,
  closed: 0.9,
  bite: 0.75,
};

interface Morph {
  influences: number[];
  index: number;
}

type StepClip = keyof typeof WALK_CLIPS | keyof typeof STAIR_CLIP;
const STEP_CLIPS = { ...WALK_CLIPS, ...STAIR_CLIP } as const;
/** Setting off, stopping, and changing between floor and stairs. */
const GOING_SPRING = 10;
const STAIR_FADE_S = 0.3;

/** How she moves on in this frame. */
export interface Walk {
  /** Metres covered since the last frame, and metres per second. */
  metres: number;
  speed: number;
  /** On the staircase: the clip and the share of its cycle at which the shoes meet the treads. */
  stairs: { clip: keyof typeof STAIR_CLIP; phase: number } | null;
  /** Stairs ahead: metres to their beginning, and the share of the cycle that has to be reached there. */
  ahead: { metres: number; phase: number } | null;
}

const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const share = (value: number) => value - Math.floor(value);
/** Difference of two moments of the cycle, at most half of it. */
const nearestPhase = (difference: number) => difference - Math.round(difference);
/** The right foot begins: it has just left the floor. */
const FIRST_STEP = share(LEFT_TOUCH_DOWN - 0.5 + 0.65);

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
  private readonly steps = new Map<StepClip, AnimationAction>();
  /** Gestures in the pose with their share, 0 to 1. The mixer can only fade evenly, which starts and ends with a jerk. */
  private readonly shares = new Map<AnimationAction, number>();
  /** 0 = strolls, 1 = walks. */
  private brisk = 0;
  private flight: { clip: keyof typeof STAIR_CLIP; share: number } | null = null;
  private stairPhase: number | null = null;
  private slack = 0;
  private phase = 0;
  /** 0 = stands, 1 = walks. */
  private going = 0;
  private goingSpeed = 0;
  private walk: Walk | null = null;
  private readonly planter: FootPlanter | null;
  private readonly visemes: { shape: keyof MouthShape; morphs: Morph[] }[];
  /** Only for a model without visemes: one shape that opens with the loudness. */
  private readonly jaw: Morph[];
  private readonly eyelids: Morph[];
  private readonly smile: Morph[];
  private readonly attention: Morph[];
  private readonly look: { bone: Object3D; part: number }[];
  private current: AnimationAction | null = null;
  private currentId: CharacterAnimationId | null = null;
  private wanted: CharacterAnimationId | null = null;
  private gestureOver = false;
  private nextBlink = 2;
  private time = 0;
  private lookTurn = 0;
  private lookSpeed = 0;
  /**
   * Bones that are moved after the clips, as the clip left them. The mixer does not write values that did not change, so everything is put
   * back before the next frame.
   */
  private readonly touched: { bone: Object3D; turn: Quaternion; at: Vector3 }[];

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
    for (const [step, { name }] of Object.entries(STEP_CLIPS)) {
      const clip = clips.find((c) => c.name === name);
      if (!clip) continue;
      // The walk is also one of the ordinary animations; a copy keeps their weights apart. Its time is set by the way she covers.
      const action = this.mixer.clipAction(clip.clone());
      action.timeScale = 0;
      action.weight = 0;
      this.steps.set(step as StepClip, action.play());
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
    this.look = Object.entries(LOOK_BONES).flatMap(([name, part]) => {
      const bone = root.getObjectByName(name);
      return bone ? [{ bone, part }] : [];
    });
    // A model without some of these bones turns the others further.
    const all = this.look.reduce((sum, { part }) => sum + part, 0);
    for (const look of this.look) look.part /= all;
    let skin: SkinnedMesh | undefined;
    root.traverse((node) => {
      if (node instanceof SkinnedMesh) skin ??= node;
    });
    this.planter = skin ? FootPlanter.for(root, skin.skeleton.bones, skin.skeleton.boneInverses) : null;
    this.touched = [...this.look.map(({ bone }) => bone), ...(this.planter?.bones ?? [])].map((bone) => ({
      bone,
      turn: bone.quaternion.clone(),
      at: bone.position.clone(),
    }));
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
    this.fadeTo(this.actions.get(id)!);
    this.currentId = id;
    return id;
  }

  /** Walks on instead of making gestures, until it is called with null. False = the model cannot walk. */
  step(walk: Walk | null): boolean {
    this.walk = this.steps.has('walking') ? walk : null;
    return this.walk !== null;
  }

  /** She was not drawn for a while or was put somewhere else. */
  reset(): void {
    this.planter?.reset();
  }

  /** Mixes the step clips and sets them to the moment that belongs to the distance covered. */
  private advance(dt: number): Steps | null {
    const { walk } = this;
    if (walk && this.going === 0) this.phase = FIRST_STEP;
    // A spring instead of a fade: it can also turn back half-way without a jerk.
    const missing = this.going - (walk ? 1 : 0);
    const push = (this.goingSpeed + GOING_SPRING * missing) * dt;
    const fade = Math.exp(-GOING_SPRING * dt);
    this.going = MathUtils.clamp((walk ? 1 : 0) + (missing + push) * fade, 0, 1);
    this.goingSpeed = (this.goingSpeed - GOING_SPRING * push) * fade;
    if (!walk && this.going < 0.002) this.going = this.goingSpeed = 0;
    if (walk) this.walkOn(walk, dt);
    const { going } = this;
    const flight = this.flight && this.steps.has(this.flight.clip) ? smooth(this.flight.share) : 0;
    const parts: Record<StepClip, number> = { climbing: 0, descending: 0, walking: 0, strolling: 0 };
    parts.walking = this.brisk * (1 - flight);
    parts.strolling = (1 - this.brisk) * (1 - flight);
    if (flight > 0) parts[this.flight!.clip] = flight;
    let stance = 0;
    for (const [clip, action] of this.steps) {
      action.weight = parts[clip] * going;
      action.time = this.phase * action.getClip().duration;
      stance += parts[clip] * STEP_CLIPS[clip].stance;
    }
    let sum = 0;
    for (const [action, share] of this.shares) {
      const next = MathUtils.clamp(share + (action === this.current ? dt : -dt) / FADE_S, 0, 1);
      this.shares.set(action, next);
      sum += smooth(next);
    }
    for (const [action, share] of this.shares) {
      action.weight = sum > 0 ? (smooth(share) / sum) * (1 - going) : 0;
      if (share === 0 && action !== this.current) {
        action.stop();
        this.shares.delete(action);
      }
    }
    if (!walk) return null;
    return {
      u: { l: share(this.phase - LEFT_TOUCH_DOWN), r: share(this.phase - LEFT_TOUCH_DOWN + 0.5) },
      stance,
      going,
    };
  }

  private walkOn({ metres, speed, stairs, ahead }: Walk, dt: number): void {
    const { strolling, walking } = WALK_CLIPS;
    const brisk = this.steps.has('strolling')
      ? MathUtils.clamp((speed - strolling.speed) / (walking.speed - strolling.speed), 0, 1)
      : 1;
    // The manner of walking changes over a step, not with every small change of the speed.
    this.brisk = this.going === 0 ? brisk : MathUtils.damp(this.brisk, brisk, 5, dt);
    if (stairs) {
      if (this.flight?.clip !== stairs.clip) this.flight = { clip: stairs.clip, share: 0 };
      this.flight.share = Math.min(1, this.flight.share + dt / STAIR_FADE_S);
      // What is missing to the right moment on the first tread is made up for with the next steps; never by going back, because a shoe that
      // has just touched the floor would be in the air again.
      const moved = this.stairPhase === null ? 0 : Math.abs(nearestPhase(stairs.phase - this.stairPhase));
      if (this.stairPhase === null) this.slack = nearestPhase(this.phase - stairs.phase);
      this.slack -= MathUtils.clamp(this.slack, -0.5 * moved, 0.5 * moved);
      this.phase = share(stairs.phase + this.slack);
      this.stairPhase = stairs.phase;
      return;
    }
    this.stairPhase = null;
    if (this.flight) {
      this.flight.share -= dt / STAIR_FADE_S;
      if (this.flight.share <= 0) this.flight = null;
    }
    // Very slow steps get shorter instead of ever slower.
    const slow = Math.sqrt(MathUtils.clamp(speed / strolling.speed, 0.12, 1));
    const stride = MathUtils.lerp(
      strolling.speed * strolling.cycle * slow,
      walking.speed * walking.cycle,
      this.brisk,
    );
    let part = metres / stride;
    if (ahead && ahead.metres > metres) {
      // Like everybody she adjusts her last steps, so that the first tread comes at the right moment.
      const usual = ahead.metres / stride;
      const off = ahead.phase - this.phase - usual;
      part *= MathUtils.clamp((usual + off - Math.round(off)) / usual, 0.72, 1.38);
    }
    this.phase = share(this.phase + part);
  }

  private fadeTo(next: AnimationAction): void {
    // A loop that is still fading out goes on where it is.
    if (!this.shares.get(next) || next.loop === LoopOnce) next.reset();
    next.play();
    this.shares.set(next, this.current ? (this.shares.get(next) ?? 0) : 1);
    this.current = next;
  }

  /**
   * @param mouth shape for the sound that is heard right now
   * @param lookAt direction of what she looks at, seen from the figure; 0 = straight ahead
   */
  update(dt: number, mouth: MouthShape, lookAt: number, expression?: Expression): void {
    for (const { bone, turn, at } of this.touched) {
      bone.quaternion.copy(turn);
      bone.position.copy(at);
    }
    const steps = this.advance(dt);
    this.mixer.update(dt);
    for (const { bone, turn, at } of this.touched) {
      turn.copy(bone.quaternion);
      at.copy(bone.position);
    }
    this.time += dt;
    const move = (morphs: Morph[], target: number, speed: number) => {
      for (const { influences, index } of morphs)
        influences[index] = MathUtils.damp(influences[index] ?? 0, MathUtils.clamp(target, 0, 1), speed, dt);
    };
    // The open shape makes room for the others, otherwise the lips would be pulled in two directions.
    const side = Math.max(mouth.wide, mouth.round, mouth.half, mouth.narrow);
    for (const { shape, morphs } of this.visemes) {
      const amount = shape === 'open' ? mouth.open * (1 - 0.6 * side) : mouth[shape];
      // Lips meet only for a moment; damped like a vowel they would never quite touch.
      move(morphs, amount * VISEME_STRENGTH[shape], shape === 'closed' || shape === 'bite' ? 38 : 20);
    }
    // A jaw alone still has to show the vowels that need little of it.
    move(this.jaw, Math.max(mouth.open, 0.4 * side), 18);
    // A smile and a spoken vowel both stretch the lips.
    move(this.smile, (expression?.smile ?? 0) * (1 - 0.7 * Math.max(mouth.open, side)), 5);
    move(this.attention, expression?.attention ?? 0, 5);
    if (this.time > this.nextBlink + BLINK_S) this.nextBlink = this.time + 2 + Math.random() * 3;
    const closed = Math.max(0, 1 - Math.abs((this.time - this.nextBlink) / (BLINK_S / 2) - 1));
    for (const { influences, index } of this.eyelids)
      influences[index] = this.time >= this.nextBlink ? closed : 0;
    // Somebody behind the figure is not followed: heads do not turn that far.
    const max = this.look.length > 1 ? MAX_LOOK.together : MAX_LOOK.head;
    const target = Math.abs(lookAt) > MathUtils.degToRad(115) ? 0 : MathUtils.clamp(lookAt, -max, max);
    // Critically damped spring in its exact form, so that it is the same at every frame rate.
    const off = this.lookTurn - target;
    const push = (this.lookSpeed + LOOK_SPRING * off) * dt;
    const fade = Math.exp(-LOOK_SPRING * dt);
    this.lookTurn = target + (off + push) * fade;
    this.lookSpeed = (this.lookSpeed - LOOK_SPRING * push) * fade;
    for (const { bone, part } of this.look) turnInRoom(bone, this.lookTurn * part);
    this.planter?.update(dt, steps);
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

const inverse = new Quaternion();
const turn = new Quaternion();
const up = new Vector3();

/** Turns a bone around the vertical axis of the room, whatever its own axes are. */
function turnInRoom(bone: Object3D, angle: number): void {
  bone.parent?.updateWorldMatrix(true, false);
  if (bone.parent) bone.parent.getWorldQuaternion(inverse).invert();
  else inverse.identity();
  bone.quaternion.premultiply(turn.setFromAxisAngle(up.set(0, 1, 0).applyQuaternion(inverse), angle));
}
