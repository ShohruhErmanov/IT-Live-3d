import type { SceneDefinition, WalkArea } from './schema.js';
import { closestPointInArea, type WalkPosition } from './walk.js';

/**
 * Walking routes over the walk areas: used by the guided tour and by every "take me there" button. The visitor sees the
 * real way through doors and up the stairs instead of a jump.
 */
interface Region {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Place where two areas meet. */
interface Portal {
  areas: [number, number];
  region: Region;
  point: WalkPosition;
}

const TOUCH_M = 0.02;
const LEVEL_M = 0.25;

const distance = (a: WalkPosition, b: WalkPosition) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function isInside(area: WalkArea, p: WalkPosition, tolerance = TOUCH_M): boolean {
  const q = closestPointInArea(area, p.x, p.z);
  return Math.hypot(p.x - q.x, p.z - q.z) <= tolerance && Math.abs(p.y - q.y) <= LEVEL_M;
}

function portalsBetween(areas: readonly WalkArea[], i: number, j: number): Portal[] {
  const a = areas[i]!;
  const b = areas[j]!;
  if (a.kind === 'floor' && b.kind === 'floor') {
    const region = {
      minX: Math.max(a.minX, b.minX),
      maxX: Math.min(a.maxX, b.maxX),
      minZ: Math.max(a.minZ, b.minZ),
      maxZ: Math.min(a.maxZ, b.maxZ),
    };
    if (region.maxX < region.minX || region.maxZ < region.minZ) return [];
    const point = closestPointInArea(a, (region.minX + region.maxX) / 2, (region.minZ + region.maxZ) / 2);
    return isInside(b, point) ? [{ areas: [i, j], region, point }] : [];
  }
  // Stairs are entered and left at the ends of their walking line.
  const [stairs, other] = a.kind === 'stairs' ? [a, b] : [b, a];
  if (stairs.kind !== 'stairs') return [];
  return [stairs.path[0]!, stairs.path[stairs.path.length - 1]!].flatMap(([x, y, z]) => {
    const point = { x, y, z };
    return isInside(other, point, 0.05)
      ? [{ areas: [i, j] as [number, number], region: { minX: x, maxX: x, minZ: z, maxZ: z }, point }]
      : [];
  });
}

/** Position along the walking line of the stairs, as segment index plus fraction. */
function parameterOnPath(path: readonly (readonly [number, number, number])[], p: WalkPosition): number {
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay, az] = path[i - 1]!;
    const [bx, by, bz] = path[i]!;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(p.x - ax - dx * t, p.z - az - dz * t, (p.y - ay - (by - ay) * t) * 0.5);
    if (d < bestDistance) {
      bestDistance = d;
      best = i - 1 + t;
    }
  }
  return best;
}

/** Points to pass between two positions in the same area, without the positions themselves. */
function pointsWithin(area: WalkArea, from: WalkPosition, to: WalkPosition): WalkPosition[] {
  if (area.kind === 'floor') return [];
  const a = parameterOnPath(area.path, from);
  const b = parameterOnPath(area.path, to);
  const between = area.path
    .map(([x, y, z], index) => ({ x, y, z, index }))
    .filter(({ index }) => index > Math.min(a, b) + 1e-6 && index < Math.max(a, b) - 1e-6)
    .map(({ x, y, z }) => ({ x, y, z }));
  return a <= b ? between : between.reverse();
}

function lengthWithin(area: WalkArea, from: WalkPosition, to: WalkPosition): number {
  const points = [from, ...pointsWithin(area, from, to), to];
  return points.slice(1).reduce((sum, p, i) => sum + distance(points[i]!, p), 0);
}

/** Point of the region with the shortest way from a to b over it. */
function shortcut({ region }: Portal, a: WalkPosition, b: WalkPosition): { x: number; z: number } {
  let best = { x: region.minX, z: region.minZ };
  let bestLength = Infinity;
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const x = Math.min(region.maxX, Math.max(region.minX, a.x + (b.x - a.x) * t));
    const z = Math.min(region.maxZ, Math.max(region.minZ, a.z + (b.z - a.z) * t));
    const length = Math.hypot(x - a.x, z - a.z) + Math.hypot(x - b.x, z - b.z);
    if (length < bestLength - 1e-9) {
      bestLength = length;
      best = { x, z };
    }
  }
  return best;
}

/** Way from one position to another, or null if no walk areas connect them. */
export function findWalkRoute(
  registry: readonly SceneDefinition[],
  from: WalkPosition,
  to: WalkPosition,
): WalkPosition[] | null {
  const areas = registry.flatMap((scene) => scene.walkAreas);
  const portals: Portal[] = [];
  for (let i = 0; i < areas.length; i++) {
    for (let j = i + 1; j < areas.length; j++) portals.push(...portalsBetween(areas, i, j));
  }

  // Dijkstra; node -1 is the start, a state is "standing in a portal, free to use both of its areas".
  const startAreas = areas.flatMap((area, i) => (isInside(area, from, 0.05) ? [i] : []));
  const goalAreas = new Set(areas.flatMap((area, i) => (isInside(area, to, 0.05) ? [i] : [])));
  const cost = portals.map(() => Infinity);
  const previous = portals.map(() => -1);
  const via = portals.map(() => -1);
  const done = new Set<number>();
  portals.forEach((portal, k) => {
    for (const area of portal.areas) {
      if (!startAreas.includes(area)) continue;
      const length = lengthWithin(areas[area]!, from, portal.point);
      if (length < cost[k]!) {
        cost[k] = length;
        via[k] = area;
      }
    }
  });

  let goalCost = Infinity;
  let goalPortal = -1;
  let goalArea = -1;
  for (const area of startAreas) {
    if (!goalAreas.has(area)) continue;
    const length = lengthWithin(areas[area]!, from, to);
    if (length < goalCost) {
      goalCost = length;
      goalArea = area;
    }
  }
  for (;;) {
    let current = -1;
    for (let k = 0; k < portals.length; k++) {
      if (!done.has(k) && cost[k]! < (current < 0 ? goalCost : cost[current]!)) current = k;
    }
    if (current < 0) break;
    done.add(current);
    const here = portals[current]!;
    for (const area of here.areas) {
      if (goalAreas.has(area)) {
        const total = cost[current]! + lengthWithin(areas[area]!, here.point, to);
        if (total < goalCost) {
          goalCost = total;
          goalPortal = current;
          goalArea = area;
        }
      }
      portals.forEach((next, k) => {
        if (done.has(k) || !next.areas.includes(area)) return;
        const total = cost[current]! + lengthWithin(areas[area]!, here.point, next.point);
        if (total < cost[k]!) {
          cost[k] = total;
          previous[k] = current;
          via[k] = area;
        }
      });
    }
  }
  if (goalArea < 0) return null;

  const chain: number[] = [];
  for (let k = goalPortal; k >= 0; k = previous[k]!) chain.unshift(k);
  const stops = [from, ...chain.map((k) => portals[k]!.point), to];
  // Cut the corners: a portal between two floors can be crossed anywhere.
  for (let round = 0; round < 12; round++) {
    chain.forEach((k, i) => {
      const { x, z } = shortcut(portals[k]!, stops[i]!, stops[i + 2]!);
      stops[i + 1] = closestPointInArea(areas[via[k]!]!, x, z);
    });
  }

  const route: WalkPosition[] = [from];
  const legs = [...chain.map((k) => via[k]!), goalArea];
  legs.forEach((area, i) => {
    route.push(...pointsWithin(areas[area]!, stops[i]!, stops[i + 1]!), stops[i + 1]!);
  });
  return route.filter((p, i) => i === 0 || distance(p, route[i - 1]!) > 1e-4);
}

/** Largest distance from a corner at which the curve begins. */
const CORNER_M = 0.6;
const CORNER_POINTS = 8;
/**
 * The walk areas keep the middle of a person about 0.3 m away from walls. A curve around the end of a wall may use this
 * much of it.
 */
export const CORNER_SLACK_M = 0.06;

/**
 * Turns the corners of a route into curves, for somebody who walks and not just looks along it. A curve that would leave
 * the walk areas becomes tighter, and stairs keep their own line.
 */
export function roundCorners(
  registry: readonly SceneDefinition[],
  route: readonly WalkPosition[],
): WalkPosition[] {
  const areas = registry.flatMap((scene) => scene.walkAreas);
  const isFree = (p: WalkPosition) =>
    areas.some((area) => {
      const q = closestPointInArea(area, p.x, p.z);
      return Math.abs(q.y - p.y) < 0.05 && Math.hypot(q.x - p.x, q.z - p.z) <= CORNER_SLACK_M;
    });
  const towards = (a: WalkPosition, b: WalkPosition, d: number): WalkPosition => {
    const t = d / distance(a, b);
    return { x: a.x + (b.x - a.x) * t, y: a.y, z: a.z + (b.z - a.z) * t };
  };
  return route.flatMap((corner, i) => {
    const before = route[i - 1];
    const after = route[i + 1];
    if (!before || !after) return [corner];
    if (Math.abs(before.y - corner.y) > 0.01 || Math.abs(after.y - corner.y) > 0.01) return [corner];
    let d = Math.min(CORNER_M, distance(before, corner) / 2, distance(corner, after) / 2);
    for (; d > 0.06; d *= 0.6) {
      const start = towards(corner, before, d);
      const end = towards(corner, after, d);
      const curve = Array.from({ length: CORNER_POINTS + 1 }, (_, k) => {
        const t = k / CORNER_POINTS;
        const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
        return {
          x: a * start.x + b * corner.x + c * end.x,
          y: corner.y,
          z: a * start.z + b * corner.z + c * end.z,
        };
      });
      const isClear = curve.every((p, k) => {
        const q = curve[k + 1] ?? p;
        return isFree(p) && isFree({ x: (p.x + q.x) / 2, y: p.y, z: (p.z + q.z) / 2 });
      });
      if (isClear) return curve;
    }
    return [corner];
  });
}
