import { describe, expect, it } from 'vitest';
import { SCENE_REGISTRY } from './registry.js';
import { ROOM_REGISTRY } from './rooms.js';
import { CORNER_SLACK_M, findWalkRoute, roundCorners } from './route.js';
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
const vector = ([x, y, z]: readonly [number, number, number]) => ({ x, y, z });
const stops = GUIDED_TOUR.map(({ roomId, entryPointId, guideAt }) => {
  const { sceneId } = ROOM_REGISTRY.find((r) => r.id === roomId)!;
  return { id: roomId, visitor: place(`${sceneId}#${entryPointId}`).point, guide: vector(guideAt) };
});
const HOME = place('hall#from-staircase').point;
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
  it.each(places.map((from) => [from.name, from] as const))(
    'connect %s with every other place without leaving the walking space',
    (_, from) => {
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
    },
  );

  it('go straight where nothing is in the way', () => {
    const from = place('hall#from-staircase');
    const to = place('hall#from-kitchen');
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
    for (let i = 1; i < stops.length; i++) {
      for (const who of ['visitor', 'guide'] as const) {
        const route = findWalkRoute(SCENE_REGISTRY, stops[i - 1]![who], stops[i]![who]);
        expect(route, `${who} to ${stops[i]!.id}`).not.toBeNull();
        expect(length(route!), `${who} to ${stops[i]!.id}`).toBeLessThan(26);
      }
    }
  });

  it('curves instead of corners stay on the floor and are hardly longer', () => {
    for (let i = 1; i < stops.length; i++) {
      const route = findWalkRoute(SCENE_REGISTRY, stops[i - 1]!.guide, stops[i]!.guide)!;
      const curved = roundCorners(SCENE_REGISTRY, route);
      expect(length(curved), stops[i]!.id).toBeLessThanOrEqual(length(route) + 1e-6);
      expect(curved[0]).toEqual(route[0]);
      expect(curved.at(-1)).toEqual(route.at(-1));
      for (const p of curved) {
        const floor = resolveWalk(SCENE_REGISTRY, p, p.x, p.z, 'hall')!;
        expect(Math.hypot(floor.x - p.x, floor.z - p.z), stops[i]!.id).toBeLessThan(CORNER_SLACK_M + 0.01);
      }
    }
  });

  /** Closest that a route comes to somebody who stands on the same storey. */
  const clearance = (route: WalkPosition[], to: WalkPosition) =>
    Math.min(
      ...route.slice(1).flatMap((b, k) => {
        const a = route[k]!;
        return Array.from({ length: 41 }, (_, t) => {
          const at = (axis: 'x' | 'y' | 'z') => a[axis] + ((b[axis] - a[axis]) * t) / 40 - to[axis];
          return Math.abs(at('y')) < 1 ? Math.hypot(at('x'), at('z')) : Infinity;
        });
      }),
    );

  it('the guide can leave every stop without walking through the visitor', () => {
    stops.forEach(({ id, guide, visitor }, i) => {
      const route = findWalkRoute(SCENE_REGISTRY, guide, stops[i + 1]?.guide ?? HOME)!;
      expect(clearance(route, visitor), id).toBeGreaterThan(0.35);
    });
  });

  it('the visitor arrives at every stop without walking through the guide', () => {
    stops.slice(1).forEach(({ id, guide, visitor }, i) => {
      const route = findWalkRoute(SCENE_REGISTRY, stops[i]!.visitor, visitor)!;
      expect(clearance(route, guide), id).toBeGreaterThan(0.7);
    });
  });
});
