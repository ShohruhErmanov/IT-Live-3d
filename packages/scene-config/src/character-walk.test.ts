import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEFT_TOUCH_DOWN, POINTING_ANGLE, STAIR_CLIP, WALK_CLIPS, characterClipName } from './character.js';
import { RISER } from './scene-helpers.js';

/** Measures the exported clips: a shoe that stands on the floor must move back exactly as fast as the figure walks on. */
type Vec = [number, number, number];
type Quat = [number, number, number, number];
interface Gltf {
  nodes: { name: string; children?: number[]; translation?: Vec; rotation?: Quat }[];
  animations: {
    name: string;
    channels: { sampler: number; target: { node: number; path: 'translation' | 'rotation' | 'scale' } }[];
    samplers: { input: number; output: number; interpolation?: string }[];
  }[];
  accessors: { bufferView: number; byteOffset?: number; count: number; type: 'SCALAR' | 'VEC3' | 'VEC4' }[];
  bufferViews: { byteOffset?: number }[];
}

const file = readFileSync(
  new URL('../../../blender/exports/characters/receptionist_desktop.glb', import.meta.url),
);
const jsonLength = file.readUInt32LE(12);
const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength)) as Gltf;

function values(index: number): number[][] {
  const { bufferView, byteOffset = 0, count, type } = gltf.accessors[index]!;
  const size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
  const start = 28 + jsonLength + (gltf.bufferViews[bufferView]!.byteOffset ?? 0) + byteOffset;
  return Array.from({ length: count }, (_, i) =>
    Array.from({ length: size }, (_, k) => file.readFloatLE(start + (i * size + k) * 4)),
  );
}

const rotate = ([x, y, z, w]: Quat, [a, b, c]: Vec): Vec => {
  const [p, q, r] = [2 * (y * c - z * b), 2 * (z * a - x * c), 2 * (x * b - y * a)];
  return [a + w * p + y * r - z * q, b + w * q + z * p - x * r, c + w * r + x * q - y * p];
};
const multiply = ([a, b, c, d]: Quat, [e, f, g, h]: Quat): Quat => [
  d * e + a * h + b * g - c * f,
  d * f - a * g + b * h + c * e,
  d * g + a * f - b * e + c * h,
  d * h - a * e - b * f - c * g,
];

/** Places of the named bones in every key frame of a clip (all bones have a key in every frame). */
function track(clip: string, bones: string[]): Record<string, Vec>[] {
  const animation = gltf.animations.find((a) => a.name === clip)!;
  const parent = new Map(gltf.nodes.flatMap((node, i) => (node.children ?? []).map((c) => [c, i] as const)));
  const keys = animation.channels.map(({ sampler, target }) => {
    const { output, interpolation } = animation.samplers[sampler]!;
    const all = values(output);
    return { ...target, values: interpolation === 'CUBICSPLINE' ? all.filter((_, i) => i % 3 === 1) : all };
  });
  const frames = Math.max(...keys.map((key) => key.values.length));
  return Array.from({ length: frames }, (_, frame) => {
    const local = (node: number, path: 'translation' | 'rotation') =>
      keys.find((key) => key.node === node && key.path === path)?.values[frame] ?? gltf.nodes[node]![path];
    const world = (node: number): { at: Vec; turn: Quat } => {
      const at = (local(node, 'translation') ?? [0, 0, 0]) as Vec;
      const turn = (local(node, 'rotation') ?? [0, 0, 0, 1]) as Quat;
      if (!parent.has(node)) return { at, turn };
      const base = world(parent.get(node)!);
      const moved = rotate(base.turn, at);
      return {
        at: [base.at[0] + moved[0], base.at[1] + moved[1], base.at[2] + moved[2]],
        turn: multiply(base.turn, turn),
      };
    };
    return Object.fromEntries(
      bones.map((bone) => [bone, world(gltf.nodes.findIndex((node) => node.name === bone)).at]),
    );
  });
}

const FPS = 30;
const SIDES = ['l', 'r'] as const;
const share = (value: number) => value - Math.floor(value);

/** Frames in which the ball of the foot is on the floor, with its speed (m/s) until the next one. */
function standing(way: keyof typeof WALK_CLIPS) {
  const { name, cycle } = WALK_CLIPS[way];
  // The last key closes the cycle and does not lie on a whole frame.
  const frames = track(name, ['ball_l', 'ball_r']).slice(0, Math.floor(cycle * FPS));
  return SIDES.flatMap((side) => {
    const ball = frames.map((frame) => frame[`ball_${side}`]!);
    const floor = Math.min(...ball.map((p) => p[1]));
    return ball.slice(0, -2).flatMap((p, i) => {
      const next = ball[i + 1]!;
      // The frame in which the shoe leaves the floor is no longer a stand.
      const later = ball[i + 2]!;
      if (p[1] > floor + 0.004 || Math.max(next[1], later[1]) > floor + 0.004) return [];
      return [{ side, frame: i, x: (next[0] - p[0]) * FPS, z: (next[2] - p[2]) * FPS }];
    });
  });
}

describe('steps of the receptionist', () => {
  it('has no curves between the keys, which compression would destroy', () => {
    const kinds = gltf.animations.flatMap((a) => a.samplers.map((s) => s.interpolation ?? 'LINEAR'));
    expect(new Set(kinds)).toEqual(new Set(['LINEAR']));
  });

  describe.each(['strolling', 'walking'] as const)('%s', (way) => {
    const { name, speed, cycle } = WALK_CLIPS[way];

    it('does not slide', () => {
      const steps = standing(way);
      expect(steps.length).toBeGreaterThan(10);
      for (const { side, frame, x, z } of steps) {
        expect(Math.abs(z + speed), `${side} frame ${frame}`).toBeLessThan(0.07);
        expect(Math.abs(x), `${side} frame ${frame}`).toBeLessThan(0.07);
      }
    });

    it('lands on the heel at the moment the web app expects', () => {
      const frames = track(name, ['foot_l', 'foot_r', 'ball_l', 'ball_r']);
      for (const side of SIDES) {
        const touch = share(LEFT_TOUCH_DOWN + (side === 'l' ? 0 : 0.5));
        const frame = frames[Math.round(touch * cycle * FPS)]!;
        const later = frames[Math.round(share(touch + 0.15) * cycle * FPS)]!;
        // The front of the shoe is still up and comes down while the foot rolls on.
        expect(frame[`ball_${side}`]![1]).toBeGreaterThan(later[`ball_${side}`]![1] + 0.02);
      }
    });

    it('lifts the feet without sinking into the floor', () => {
      for (const bone of ['ball_l', 'ball_r']) {
        const heights = track(name, [bone]).map((frame) => frame[bone]![1]);
        expect(Math.min(...heights)).toBeGreaterThan(-0.01);
        expect(Math.max(...heights)).toBeGreaterThan(0.03);
      }
    });
  });

  it.each(['climbing', 'descending'] as const)('keeps the shoes on the treads while %s', (way) => {
    const { name, goingM, touchDown } = STAIR_CLIP[way];
    const frames = track(name, ['ball_l', 'ball_r', 'foot_l', 'foot_r']);
    const rise = way === 'climbing' ? RISER : -RISER;
    // The figure moves along the slope, two treads in one second; a standing shoe has to stay where it is meanwhile.
    for (const side of SIDES) {
      const at = frames.map((frame, i) => {
        const [x, y, z] = frame[`ball_${side}`]!;
        const t = i / FPS;
        return { x, y: y + 2 * rise * t, z: z + 2 * goingM * t };
      });
      const start = Math.round((touchDown + (side === 'l' ? 0 : 0.5)) * FPS) % FPS;
      // The heel touches first, the front of the shoe a moment later. Then the shoe stands still, until it rolls over the toes and its
      // joint, which is measured here, rises.
      for (let i = start + 4; i < Math.min(start + 9, at.length - 1); i++) {
        const [a, b] = [at[i]!, at[i + 1]!];
        expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * FPS, `${side} frame ${i}`).toBeLessThan(
          i < start + 8 ? 0.01 : 0.12,
        );
      }
    }
  });

  it('points to the side that the web app expects', () => {
    const { hand_l: hand, upperarm_l: shoulder } = track(characterClipName('pointing'), [
      'hand_l',
      'upperarm_l',
    ])[30]!;
    const angle = Math.atan2(hand![0] - shoulder![0], hand![2] - shoulder![2]);
    expect(Math.abs(angle - POINTING_ANGLE)).toBeLessThan(0.15);
  });
});
