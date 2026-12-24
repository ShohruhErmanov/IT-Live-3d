import {
  AnimationClip,
  Bone,
  BoxGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  Mesh,
  VectorKeyframeTrack,
} from 'three';
import { describe, expect, it } from 'vitest';
import { CharacterAnimator } from './character-animator';

const clip = (name: string, seconds = 1) =>
  new AnimationClip(name, seconds, [
    new VectorKeyframeTrack('Hips.position', [0, seconds], [0, 0, 0, 0, 1, 0]),
  ]);

function model(morphs: string[] = []) {
  const root = new Group();
  const hips = new Bone();
  hips.name = 'Hips';
  const head = new Bone();
  head.name = 'Head';
  hips.add(head);
  const geometry = new BoxGeometry();
  geometry.morphAttributes.position = morphs.map(() => new Float32BufferAttribute(new Float32Array(72), 3));
  const face = new Mesh(geometry);
  face.morphTargetDictionary = Object.fromEntries(morphs.map((name, i) => [name, i]));
  face.morphTargetInfluences = morphs.map(() => 0);
  root.add(hips, face);
  return { root, head, face };
}
const run = (animator: CharacterAnimator, seconds: number, loudness = 0, angle = 0) => {
  for (let t = 0; t < seconds; t += 1 / 60) animator.update(1 / 60, loudness, angle);
};

describe('character animator', () => {
  it('refuses a model without the idle clip', () => {
    expect(() => new CharacterAnimator(model().root, [clip('ACT_talking')])).toThrow(/ACT_idle/);
  });

  it('plays the closest clip the model has', () => {
    const animator = new CharacterAnimator(model().root, [clip('ACT_idle'), clip('ACT_talking')]);
    expect(animator.play('pointing')).toBe('talking');
    expect(animator.play('thinking')).toBe('idle');
  });

  it('returns to idle after a gesture', () => {
    const animator = new CharacterAnimator(model().root, [clip('ACT_idle'), clip('ACT_waving', 0.5)]);
    expect(animator.play('greeting')).toBe('waving');
    run(animator, 1);
    // Already idle again: playing the gesture once more really starts it.
    expect(animator.play('waving')).toBe('waving');
  });

  it('moves the mouth with the loudness, and only if there is a mouth', () => {
    const talker = model(['jawOpen']);
    const animator = new CharacterAnimator(talker.root, [clip('ACT_idle')]);
    run(animator, 0.5, 0.8);
    expect(talker.face.morphTargetInfluences![0]).toBeCloseTo(0.8, 1);
    run(animator, 0.5, 0);
    expect(talker.face.morphTargetInfluences![0]).toBeCloseTo(0, 1);
    expect(new CharacterAnimator(model().root, [clip('ACT_idle')]).canMoveMouth).toBe(false);
  });

  it('looks at the visitor without turning further than a neck can', () => {
    const { root, head } = model();
    const animator = new CharacterAnimator(root, [clip('ACT_idle')]);
    const turn = () => new Euler().setFromQuaternion(head.quaternion, 'YXZ').y;
    run(animator, 3, 0, 0.5);
    expect(turn()).toBeCloseTo(0.5, 1);
    run(animator, 3, 0, 1.4);
    expect(turn()).toBeLessThan(0.9);
    run(animator, 3, 0, Math.PI);
    expect(turn()).toBeCloseTo(0, 1);
  });
});
