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
  HEAD_BONE,
  LOOPING_CLIPS,
  MOUTH_MORPHS,
  REQUIRED_CLIP,
  characterClipName,
} from '@itla/scene-config';

const FADE_S = 0.3;
const BLINK_S = 0.14;
const MAX_HEAD_TURN = MathUtils.degToRad(50);

/**
 * Plays the clips a model really has. Everything optional (gestures, mouth, eyelids, head) is looked up once; what the
 * model lacks is left out and never imitated.
 */
export class CharacterAnimator {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<CharacterAnimationId, AnimationAction>();
  private readonly mouth: { influences: number[]; index: number }[];
  private readonly eyelids: { influences: number[]; index: number }[];
  private readonly head: Object3D | undefined;
  private current: CharacterAnimationId | null = null;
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
    this.mixer.addEventListener('finished', () => this.play(REQUIRED_CLIP));
    this.mouth = this.findMorphs(MOUTH_MORPHS).slice(0, 1);
    this.eyelids = this.findMorphs(BLINK_MORPHS);
    this.head = root.getObjectByName(HEAD_BONE);
    if (this.head) this.headPose.copy(this.head.quaternion);
    this.play(REQUIRED_CLIP);
  }

  get canMoveMouth(): boolean {
    return this.mouth.length > 0;
  }

  /** Cross-fades to an animation, or to the closest one the model has. */
  play(wanted: CharacterAnimationId): CharacterAnimationId {
    let id = wanted;
    while (!this.actions.has(id)) id = CLIP_FALLBACK[id];
    if (id === this.current) return id;
    const next = this.actions.get(id)!.reset().play();
    if (this.current) this.actions.get(this.current)!.crossFadeTo(next, FADE_S, true);
    this.current = id;
    return id;
  }

  /**
   * @param loudness 0–1, how loud the voice is right now; opens the mouth if the model has a shape for it
   * @param visitorAngle direction of the visitor seen from the figure, 0 = straight ahead
   */
  update(dt: number, loudness: number, visitorAngle: number): void {
    this.head?.quaternion.copy(this.headPose);
    this.mixer.update(dt);
    this.time += dt;
    for (const { influences, index } of this.mouth) {
      influences[index] = MathUtils.damp(influences[index] ?? 0, MathUtils.clamp(loudness, 0, 1), 18, dt);
    }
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

  private findMorphs(names: readonly string[]) {
    const found: { influences: number[]; index: number }[] = [];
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
