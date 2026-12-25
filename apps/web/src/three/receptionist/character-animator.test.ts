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
import { SILENT_MOUTH, type MouthShape } from '../../features/receptionist/voice/mouth-shape';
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
const run = (animator: CharacterAnimator, seconds: number, mouth: Partial<MouthShape> = {}, angle = 0) => {
  for (let t = 0; t < seconds; t += 1 / 60) animator.update(1 / 60, { ...SILENT_MOUTH, ...mouth }, angle);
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

  it('plays a gesture once although it is wanted in every frame, then goes on as told', () => {
    const clips = [clip('ACT_idle'), clip('ACT_talking'), clip('ACT_waving', 0.5)];
    const animator = new CharacterAnimator(model().root, clips);
    expect(animator.play('greeting', 'talking')).toBe('waving');
    run(animator, 1);
    expect(animator.play('greeting', 'talking')).toBe('talking');
    expect(animator.play('greeting')).toBe('idle');
    animator.play('listening');
    expect(animator.play('greeting')).toBe('waving');
  });

  it('forms vowels with a model that has mouth shapes, in every mesh that has them', () => {
    const names = ['aa', 'I', 'O', 'SS', 'E', 'U', 'PP', 'FF'].map((name) => `viseme_${name}`);
    const { root, face } = model([...names, 'jawOpen']);
    const animator = new CharacterAnimator(root, [clip('ACT_idle')]);
    run(animator, 0.5, { open: 0.8, round: 0.8 });
    const [open, wide, round, , , , closed] = face.morphTargetInfluences!;
    expect(round).toBeGreaterThan(open!);
    expect(open).toBeGreaterThan(0);
    expect([wide, closed, face.morphTargetInfluences!.at(-1)]).toEqual([0, 0, 0]);
    run(animator, 0.5, { closed: 1 });
    expect(face.morphTargetInfluences![6]).toBeGreaterThan(0.8);
    expect(face.morphTargetInfluences![0]).toBeLessThan(0.01);
  });

  it('smiles, but not over a spoken vowel', () => {
    const { root, face } = model(['mouthSmileLeft']);
    const animator = new CharacterAnimator(root, [clip('ACT_idle')]);
    const smile = (open: number) => {
      for (let i = 0; i < 120; i += 1)
        animator.update(1 / 60, { ...SILENT_MOUTH, open }, 0, { smile: 0.5, attention: 0 });
      return face.morphTargetInfluences![0]!;
    };
    expect(smile(0)).toBeCloseTo(0.5, 1);
    expect(smile(1)).toBeLessThan(0.2);
  });

  it('moves the jaw with the loudness if there are no mouth shapes, and only if there is a jaw', () => {
    const talker = model(['jawOpen']);
    const animator = new CharacterAnimator(talker.root, [clip('ACT_idle')]);
    run(animator, 0.5, { open: 0.8 });
    expect(talker.face.morphTargetInfluences![0]).toBeCloseTo(0.8, 1);
    run(animator, 0.5);
    expect(talker.face.morphTargetInfluences![0]).toBeCloseTo(0, 1);
    expect(new CharacterAnimator(model().root, [clip('ACT_idle')]).canMoveMouth).toBe(false);
  });

  it('looks at the visitor without turning further than a neck can', () => {
    const { root, head } = model();
    const animator = new CharacterAnimator(root, [clip('ACT_idle')]);
    const turn = () => new Euler().setFromQuaternion(head.quaternion, 'YXZ').y;
    run(animator, 3, {}, 0.5);
    expect(turn()).toBeCloseTo(0.5, 1);
    run(animator, 3, {}, 1.4);
    expect(turn()).toBeLessThan(0.9);
    run(animator, 3, {}, Math.PI);
    expect(turn()).toBeCloseTo(0, 1);
  });
});
