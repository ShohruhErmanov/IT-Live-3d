import { describe, expect, it } from 'vitest';
import { SCENE_REGISTRY } from './registry.js';
import { ROOM_REGISTRY } from './rooms.js';
import { findWalkRoute } from './route.js';
import { GUIDED_TOUR } from './tour.js';
import { resolveWalk, type WalkPosition } from './walk.js';

const places = SCENE_REGISTRY.flatMap((scene) =>
  scene.entryPoints.map(({ id, position: [x, y, z] }) => ({
    name: `${scene.id}#${id}`,
    sceneId: scene.id,
    point: { x, y, z },
  })),
);
const place = (name: string) => places.find((p) => p.name === name)!;
const length = (route: WalkPosition[]) =>
  route.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - route[i]!.x, p.z - route[i]!.z), 0);

/** Follows the route in 5 cm steps with the same function that moves the visitor. */
function walk(start: (typeof places)[number], route: WalkPosition[]) {
  let position: WalkPosition = start.point;
  let sceneId = start.sceneId;
  let worst = 0;
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!;
    const b = route[i]!;
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
    for (let s = 1; s <= steps; s++) {
      const x = a.x + ((b.x - a.x) * s) / steps;
      const z = a.z + ((b.z - a.z) * s) / steps;
      const next = resolveWalk(SCENE_REGISTRY, position, x, z, sceneId);
      if (!next) throw new Error('left the walking space');
      worst = Math.max(worst, Math.hypot(next.x - x, next.z - z));
      position = next;
      sceneId = next.sceneId;
    }
  }
  return { position, sceneId, worst };
}

describe('walking routes', () => {
  it('connect every pair of places without leaving the walking space', () => {
    for (const from of places) {
      for (const to of places) {
        if (from === to) continue;
        const route = findWalkRoute(SCENE_REGISTRY, from.point, to.point);
        const name = `${from.name} -> ${to.name}`;
        expect(route, name).not.toBeNull();
        const end = walk(from, route!);
        expect(end.worst, name).toBeLessThan(0.03);
        expect(Math.hypot(end.position.x - to.point.x, end.position.z - to.point.z), name).toBeLessThan(0.03);
        expect(Math.abs(end.position.y - to.point.y), name).toBeLessThan(0.15);
      }
    }
  });

  it('go straight where nothing is in the way', () => {
    const from = place('hall#from-staircase');
    const to = place('hall#scratch-room-door');
    const direct = Math.hypot(from.point.x - to.point.x, from.point.z - to.point.z);
    expect(length(findWalkRoute(SCENE_REGISTRY, from.point, to.point)!)).toBeLessThan(direct * 1.05);
  });

  it('climb the stairs instead of cutting through the storey', () => {
    const route = findWalkRoute(
      SCENE_REGISTRY,
      place('academy-exterior#front-of-entrance').point,
      place('hall#reception-door').point,
    )!;
    const heights = route.map((p) => p.y);
    expect(heights.some((y) => y > 1 && y < 3)).toBe(true);
    expect(length(route)).toBeLessThan(25);
  });

  it('return null when the target is not a walkable place', () => {
    expect(findWalkRoute(SCENE_REGISTRY, places[0]!.point, { x: 50, y: 0, z: 50 })).toBeNull();
  });

  it('tour stops are visited in walking order without long detours', () => {
    const stops = GUIDED_TOUR.map((stop) => {
      const room = ROOM_REGISTRY.find((r) => r.id === stop.roomId)!;
      return place(`${room.sceneId}#${room.entryPointId}`).point;
    });
    for (let i = 1; i < stops.length; i++) {
      expect(length(findWalkRoute(SCENE_REGISTRY, stops[i - 1]!, stops[i]!)!)).toBeLessThan(25);
    }
  });
});
