import { readFileSync } from 'node:fs';
import { GUIDED_TOUR, getRoom, type WalkPosition } from '@itla/scene-config';
import { Group, Vector3, type AnimationClip, type Object3D } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { SILENT_MOUTH } from '../../features/receptionist/voice/mouth-shape';
import { GuideWalker } from '../guide/guide-walker';
import { CharacterAnimator } from './character-animator';

/**
 * The real model of the website, moved by the real code: what a visitor would see, measured in every frame. In December 2026 the
 * compression had destroyed the curves of all clips and she trembled by centimetres; no test looked at the finished file.
 */
const DT = 1 / 60;
const SIDES = ['l', 'r'] as const;
/** The joint of the toes lies this low while the front of the shoe carries. */
const ON_FLOOR_M = 0.03;
let load: () => Promise<{ scene: Group; animations: AnimationClip[] }>;

beforeAll(() => {
  // Pictures are of no interest here and Node cannot decode them.
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', () => Promise.resolve({ width: 1, height: 1, close: () => undefined }));
  const file = readFileSync(
    new URL('../../../../../blender/exports/web/desktop/receptionist.glb', import.meta.url),
  );
  const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
  load = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '');
});

async function figure() {
  const { scene, animations } = await load();
  const body = new Group();
  body.add(scene);
  const bone = (name: string): Object3D => scene.getObjectByName(name)!;
  return { body, animator: new CharacterAnimator(scene, animations), bone };
}

/** Change of the way per frame from one frame to the next, in millimetres: 0 while something moves evenly. */
class Jerk {
  private readonly last: Vector3[] = [];
  private sum = 0;
  private count = 0;
  worst = 0;

  add(place: Vector3): void {
    this.last.push(place.clone());
    if (this.last.length > 3) this.last.shift();
    const [a, b, c] = this.last;
    if (!a || !b || !c) return;
    const size = Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y, c.z - 2 * b.z + a.z) * 1000;
    this.worst = Math.max(this.worst, size);
    this.sum += size * size;
    this.count += 1;
  }

  get usual(): number {
    return Math.sqrt(this.sum / Math.max(1, this.count));
  }
}

const place = new Vector3();
const at = ([x, y, z]: readonly [number, number, number]): WalkPosition => ({ x, y, z });
const stops = GUIDED_TOUR.map((s) => ({ ...s, guide: at(s.guideAt), sceneId: getRoom(s.roomId).sceneId }));

describe('the figure of the website', () => {
  it.each(['idle', 'listening', 'thinking', 'talking', 'explaining', 'pointing'] as const)(
    'does not tremble while %s',
    async (id) => {
      const { body, animator, bone } = await figure();
      const jerks = { Head: new Jerk(), pelvis: new Jerk(), foot_l: new Jerk(), foot_r: new Jerk() };
      for (let time = 0; time < 14; time += DT) {
        animator.play(id);
        animator.update(DT, SILENT_MOUTH, 0.2);
        body.updateMatrixWorld(true);
        for (const [name, jerk] of Object.entries(jerks)) jerk.add(bone(name).getWorldPosition(place));
      }
      // The trembling model had 20 mm for the head and 11 mm for the hips.
      expect(jerks.Head.usual).toBeLessThan(0.25);
      expect(jerks.pelvis.usual).toBeLessThan(0.1);
      for (const foot of [jerks.foot_l, jerks.foot_r]) expect(foot.worst).toBeLessThan(0.5);
    },
  );

  it('walks the whole tour smoothly and without sliding on the floor', async () => {
    const { body, animator, bone } = await figure();
    const walker = new GuideWalker(stops[0]!.guide, stops[0]!.sceneId);
    for (const { guide, roomId } of stops.slice(1)) {
      expect(walker.goTo(guide), roomId).toBe(true);
      const jerks = { Head: new Jerk(), pelvis: new Jerk(), ball_l: new Jerk(), ball_r: new Jerk() };
      const slides: number[] = [];
      let before: Vector3[] | null = null;
      for (let time = 0, rest = 0; rest < 2.5; time += DT) {
        expect(time, roomId).toBeLessThan(90);
        walker.update(DT, {
          visitor: { x: 100, y: 1.6, z: 100 },
          doors: [],
          followerDistance: null,
          face: { angle: walker.remaining > 0 ? 0 : 2, exact: false },
        });
        if (walker.remaining === 0) rest += DT;
        const { clip, phase, speed, position } = walker;
        body.position.set(position.x, position.y, position.z);
        body.rotation.y = walker.facing;
        const stairs = clip === 'climbing' || clip === 'descending';
        animator.step(
          clip === 'idle'
            ? null
            : {
                metres: speed * DT,
                speed,
                stairs: stairs && phase !== null ? { clip, phase } : null,
                ahead: walker.stairsAhead,
              },
        );
        animator.update(DT, SILENT_MOUTH, 0);
        body.updateMatrixWorld(true);
        for (const [name, jerk] of Object.entries(jerks)) jerk.add(bone(name).getWorldPosition(place));
        const balls = SIDES.map((side) => bone(`ball_${side}`).getWorldPosition(new Vector3()));
        balls.forEach((ball, i) => {
          const last = before?.[i];
          if (last && !stairs && Math.max(ball.y, last.y) - position.y < ON_FLOOR_M)
            slides.push(Math.hypot(ball.x - last.x, ball.z - last.z) / DT);
        });
        before = balls;
      }
      expect(jerks.Head.usual, roomId).toBeLessThan(1.2);
      expect(jerks.Head.worst, roomId).toBeLessThan(5);
      expect(jerks.pelvis.worst, roomId).toBeLessThan(5);
      // A foot swings and lands, but it is never suddenly somewhere else.
      for (const ball of [jerks.ball_l, jerks.ball_r]) expect(ball.worst, roomId).toBeLessThan(40);
      slides.sort((a, b) => a - b);
      expect(slides.length, roomId).toBeGreaterThan(100);
      // The last tenth holds the moments in which a shoe leaves the floor or arrives.
      expect(slides[Math.floor(slides.length * 0.9)], roomId).toBeLessThan(0.05);
    }
  });
});
