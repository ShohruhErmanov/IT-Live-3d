import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCENE_REGISTRY, getScene } from './registry.js';
import { ROOM_REGISTRY } from './rooms.js';
import { GUIDED_TOUR } from './tour.js';
import { ACADEMY_MODULES, type AcademyModule, type WalkArea } from './schema.js';
import { closestPointInArea, resolveWalk, type WalkPosition, type WalkResult } from './walk.js';

/** Checks the registry against the geometry that Blender really exported. */
type Triangle = [number, number, number, number, number, number, number, number, number];
interface GltfJson {
  nodes: { name: string; mesh?: number; matrix?: number[]; translation?: number[]; rotation?: number[] }[];
  meshes: { primitives: { attributes: { POSITION: number }; indices: number; material: number }[] }[];
  materials: { name: string }[];
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
}

const url = (id: AcademyModule) => new URL(`../../../blender/exports/rooms/${id}.glb`, import.meta.url);

function readTriangles(id: AcademyModule): { triangle: Triangle; material: string }[] {
  const file = readFileSync(url(id));
  const jsonLength = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength)) as GltfJson;
  const bin = 20 + jsonLength + 8;
  const out: { triangle: Triangle; material: string }[] = [];
  for (const node of gltf.nodes) {
    if (node.mesh === undefined) continue;
    if (node.matrix || node.translation || node.rotation) throw new Error(`${node.name} is not baked`);
    for (const primitive of gltf.meshes[node.mesh]!.primitives) {
      const position = gltf.accessors[primitive.attributes.POSITION]!;
      const positionView = gltf.bufferViews[position.bufferView]!;
      const p0 = bin + (positionView.byteOffset ?? 0) + (position.byteOffset ?? 0);
      const stride = positionView.byteStride ?? 12;
      const index = gltf.accessors[primitive.indices]!;
      const i0 = bin + (gltf.bufferViews[index.bufferView]!.byteOffset ?? 0) + (index.byteOffset ?? 0);
      const at = (i: number) =>
        index.componentType === 5125 ? file.readUInt32LE(i0 + i * 4) : file.readUInt16LE(i0 + i * 2);
      for (let i = 0; i < index.count; i += 3) {
        const triangle = [0, 1, 2].flatMap((k) => {
          const o = p0 + at(i + k) * stride;
          return [file.readFloatLE(o), file.readFloatLE(o + 4), file.readFloatLE(o + 8)];
        }) as Triangle;
        out.push({ triangle, material: gltf.materials[primitive.material]!.name });
      }
    }
  }
  return out;
}

/** Distance along a ray to a triangle (Möller–Trumbore), or Infinity. */
function hit(o: WalkPosition, d: WalkPosition, t: Triangle): number {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
  const e1 = [bx - ax, by - ay, bz - az] as const;
  const e2 = [cx - ax, cy - ay, cz - az] as const;
  const px = d.y * e2[2] - d.z * e2[1];
  const py = d.z * e2[0] - d.x * e2[2];
  const pz = d.x * e2[1] - d.y * e2[0];
  const det = e1[0] * px + e1[1] * py + e1[2] * pz;
  if (Math.abs(det) < 1e-12) return Infinity;
  const sx = o.x - ax;
  const sy = o.y - ay;
  const sz = o.z - az;
  const u = (sx * px + sy * py + sz * pz) / det;
  if (u < 0 || u > 1) return Infinity;
  const qx = sy * e1[2] - sz * e1[1];
  const qy = sz * e1[0] - sx * e1[2];
  const qz = sx * e1[1] - sy * e1[0];
  const v = (d.x * qx + d.y * qy + d.z * qz) / det;
  if (v < 0 || u + v > 1) return Infinity;
  const distance = (e2[0] * qx + e2[1] * qy + e2[2] * qz) / det;
  return distance > 0 ? distance : Infinity;
}

function samples(area: WalkArea): WalkPosition[] {
  const points: WalkPosition[] = [];
  if (area.kind === 'floor') {
    const nx = Math.min(24, Math.ceil((area.maxX - area.minX) / 0.2));
    const nz = Math.min(24, Math.ceil((area.maxZ - area.minZ) / 0.2));
    for (let i = 0; i <= nx; i++) {
      for (let j = 0; j <= nz; j++) {
        const x = area.minX + ((area.maxX - area.minX) * i) / nx;
        const z = area.minZ + ((area.maxZ - area.minZ) * j) / nz;
        points.push(closestPointInArea(area, x, z));
      }
    }
    return points;
  }
  for (let i = 1; i < area.path.length; i++) {
    const [ax, , az] = area.path[i - 1]!;
    const [bx, , bz] = area.path[i]!;
    const length = Math.hypot(bx - ax, bz - az);
    const steps = Math.ceil(length / 0.1);
    for (let s = 0; s <= steps; s++) {
      for (const side of [-1, 0, 1]) {
        const offset = (side * area.halfWidthM) / length;
        const x = ax + ((bx - ax) * s) / steps - (bz - az) * offset;
        const z = az + ((bz - az) * s) / steps + (bx - ax) * offset;
        points.push(closestPointInArea(area, x, z));
      }
    }
  }
  return points;
}

/** The leaves of the glass doors swing open in the browser, so their closed position is no obstacle. */
const LEAVES = [
  { min: [-2.862, 0, 7.78], max: [-1.199, 2.165, 7.96] },
  ...(
    JSON.parse(readFileSync(new URL('../../../blender/exports/doors.json', import.meta.url), 'utf8')) as {
      box: { min: number[]; max: number[] };
    }[]
  ).map(({ box }) => box),
];
const isLeaf = (t: Triangle) =>
  LEAVES.some(({ min, max }) => t.every((v, i) => v >= min[i % 3]! - 1e-3 && v <= max[i % 3]! + 1e-3));

const surfaces = ACADEMY_MODULES.flatMap(readTriangles);
const triangles = surfaces.filter(({ triangle }) => !isLeaf(triangle));
type Surface = (typeof triangles)[number];
const near = (from: Surface[], p: WalkPosition, reach: number, below = 0.4, above = 1.8) =>
  from.filter(({ triangle: t }) => {
    return (
      Math.min(t[0], t[3], t[6]) <= p.x + reach &&
      Math.max(t[0], t[3], t[6]) >= p.x - reach &&
      Math.min(t[2], t[5], t[8]) <= p.z + reach &&
      Math.max(t[2], t[5], t[8]) >= p.z - reach &&
      Math.min(t[1], t[4], t[7]) <= p.y + above &&
      Math.max(t[1], t[4], t[7]) >= p.y - below
    );
  });

const allAreas = SCENE_REGISTRY.flatMap((scene) => scene.walkAreas.map((area) => ({ scene, area })));

/** Something is in the way; the object itself may start up to 25 cm before its middle. */
const isBlocked = (eye: WalkPosition, [x, y, z]: readonly [number, number, number]) => {
  const length = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
  const d = { x: (x - eye.x) / length, y: (y - eye.y) / length, z: (z - eye.z) / length };
  const middle = { x: (eye.x + x) / 2, y: (eye.y + y) / 2, z: (eye.z + z) / 2 };
  return near(triangles, middle, length / 2 + 0.1, length, length).some(
    ({ triangle, material }) => !/Glass_Clear|Tinted/.test(material) && hit(eye, d, triangle) < length - 0.25,
  );
};

describe('academy model', () => {
  it('has an exported file for every module', () => {
    for (const id of ACADEMY_MODULES) expect(existsSync(url(id)), id).toBe(true);
  });

  it.each(allAreas.map(({ area }) => [area.id, area] as const))('walk area "%s" is free space', (_, area) => {
    const problems = new Set<string>();
    const points = samples(area);
    const middle = points[Math.floor(points.length / 2)]!;
    const radius = Math.max(...points.map((p) => Math.hypot(p.x - middle.x, p.z - middle.z))) + 0.2;
    const candidates = near(triangles, middle, radius, 5, 6);
    for (const p of points) {
      const around = near(candidates, p, 0.15);
      const at = `${p.x.toFixed(2)}, ${(-p.z).toFixed(2)}`;
      // Several probes, because a single ray can fall between two bars of the street grate.
      const support = Math.min(
        ...[-0.04, 0.001, 0.04].flatMap((offset) => {
          const knee = { x: p.x + offset, y: p.y + 0.6, z: p.z + 0.001 };
          return around.map((a) => hit(knee, { x: 0, y: -1, z: 0 }, a.triangle));
        }),
      );
      const gap = 0.6 - support;
      if (Math.abs(gap) > 0.14) problems.add(`floor off by ${gap.toFixed(2)} m at ${at}`);
      for (const height of [0.45, 0.8, 1.2, 1.6]) {
        const eye = { x: p.x, y: p.y + height, z: p.z };
        for (let k = 0; k < 16; k++) {
          const a = (k * Math.PI) / 8;
          const d = { x: Math.cos(a), y: 0, z: Math.sin(a) };
          for (const { triangle, material } of around) {
            if (hit(eye, d, triangle) < 0.15) problems.add(`${material} at ${at} height ${height}`);
          }
        }
      }
    }
    expect([...problems].slice(0, 12)).toEqual([]);
  });

  const usable = SCENE_REGISTRY.flatMap((scene) =>
    scene.interactiveObjects.flatMap((object) =>
      object.interaction ? [{ scene, object, interaction: object.interaction }] : [],
    ),
  );
  it.each(
    usable.map(
      ({ scene, object, interaction }) => [`${scene.id}#${object.id}`, scene, object, interaction] as const,
    ),
  )('object "%s" can be seen and reached', (_, scene, object, interaction) => {
    const [x, , z] = object.position;
    const reachable = scene.walkAreas.flatMap(samples).some((p) => {
      const eye = { x: p.x, y: p.y + scene.camera.eyeHeightM, z: p.z };
      const away = Math.hypot(eye.x - x, eye.y - object.position[1], eye.z - z);
      return away <= interaction.reachM && !isBlocked(eye, object.position);
    });
    expect(reachable).toBe(true);
  });

  it('objects can be looked at from the place that belongs to them', () => {
    for (const { scene, object, interaction } of usable) {
      if (interaction.type !== 'inspect') continue;
      const [x, y, z] = interaction.standAt;
      const onFloor = scene.walkAreas.some((area) => {
        const p = closestPointInArea(area, x, z);
        return Math.hypot(p.x - x, p.z - z) < 0.01 && Math.abs(p.y - y) < 0.05;
      });
      expect(onFloor, object.id).toBe(true);
      const eye = { x, y: y + scene.camera.eyeHeightM, z };
      const [ox, oy, oz] = object.position;
      expect(Math.hypot(ox - x, oy - eye.y, oz - z), object.id).toBeLessThan(interaction.reachM);
      expect(isBlocked(eye, object.position), object.id).toBe(false);
    }
  });

  it('objects lie on the exported geometry', () => {
    const floating = usable.filter(({ object }) => {
      const [x, y, z] = object.position;
      if (object.interaction?.type === 'receptionist') return false; // a place in the room, not a thing
      return near(surfaces, { x, y, z }, 0.2, 0.2, 0.2).length === 0;
    });
    // The glass leaf of the co-working space stands open: both sides of this door mark the empty doorway.
    expect(floating.map(({ scene, object }) => `${scene.id}#${object.id}`)).toEqual([
      'hall#study-room-door',
      'study-room#hall-door',
    ]);
  });

  it('the sign of an unseen room is in reach from its arrival point', () => {
    for (const room of ROOM_REGISTRY.filter((r) => r.interior === 'unseen')) {
      const scene = getScene(room.sceneId);
      const [x, y, z] = scene.entryPoints.find((e) => e.id === room.entryPointId)!.position;
      const object = scene.interactiveObjects.find((o) => o.id === room.interactionPoints[0])!;
      const [ox, oy, oz] = object.position;
      const eye = { x, y: y + scene.camera.eyeHeightM, z };
      expect(Math.hypot(ox - x, oy - eye.y, oz - z), room.id).toBeLessThan(object.interaction!.reachM);
      expect(isBlocked(eye, object.position), room.id).toBe(false);
    }
  });

  it('can be walked from the street to every place', () => {
    const touches = (a: WalkArea, b: WalkArea) =>
      samples(a).some((p) => {
        const q = closestPointInArea(b, p.x, p.z);
        return Math.hypot(p.x - q.x, p.z - q.z) < 0.02 && Math.abs(p.y - q.y) < 0.2;
      });
    const reached = new Set([allAreas[0]!.area]);
    for (const current of reached) {
      for (const { area } of allAreas) {
        if (!reached.has(area) && (touches(current, area) || touches(area, current))) reached.add(area);
      }
    }
    expect(allAreas.filter(({ area }) => !reached.has(area)).map(({ area }) => area.id)).toEqual([]);
  });

  it('climbs the stairs step by step without jumping to another storey', () => {
    let position: WalkPosition = { x: -2.6, y: 0, z: 7.15 };
    let sceneId: (typeof SCENE_REGISTRY)[number]['id'] = 'staircase';
    const targets = [
      [-3.6, 6.8],
      [-3.6, 3.9],
      [-2.88, 3.18],
      [-1.2, 3.18],
      [-0.48, 3.9],
      [-0.3, 4.8],
      [1.5, 4.5],
    ] as const;
    for (const [tx, tz] of targets) {
      for (let i = 0; i < 400 && Math.hypot(tx - position.x, tz - position.z) > 0.05; i++) {
        const d = Math.hypot(tx - position.x, tz - position.z);
        const step = Math.min(0.03, d);
        const next: WalkResult = resolveWalk(
          SCENE_REGISTRY,
          position,
          position.x + ((tx - position.x) / d) * step,
          position.z + ((tz - position.z) / d) * step,
          sceneId,
        )!;
        expect(Math.abs(next.y - position.y)).toBeLessThan(0.09);
        position = next;
        sceneId = next.sceneId;
      }
    }
    expect(position.y).toBeCloseTo(3.8, 1);
    expect(sceneId).toBe('hall');
  });
});

describe('guided tour in the model', () => {
  it.each(GUIDED_TOUR.map((stop) => [stop.roomId, stop] as const))(
    'the visitor sees what is explained in "%s"',
    (_, stop) => {
      const scene = getScene(ROOM_REGISTRY.find((room) => room.id === stop.roomId)!.sceneId);
      const [x, y, z] = scene.entryPoints.find((e) => e.id === stop.entryPointId)!.position;
      const eye = { x, y: y + scene.camera.eyeHeightM, z };
      const [gx, gy, gz] = stop.guideAt;
      expect(isBlocked(eye, [gx, gy + 1.45, gz]), 'guide').toBe(false);
      for (const { pointAt } of stop.parts) {
        const object = scene.interactiveObjects.find((o) => o.id === pointAt);
        if (object) expect(isBlocked(eye, object.position), pointAt).toBe(false);
      }
    },
  );
});
