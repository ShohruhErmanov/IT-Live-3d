import type { SceneDefinition, WalkArea } from './schema.js';

/**
 * Pure walking geometry (no React, no three.js). All coordinates are glTF space: metres, Y up, shared academy origin.
 * An area is the space the visitor's centre may occupy, so wall clearance is already included in its size.
 */
export interface WalkPosition {
  x: number;
  y: number;
  z: number;
}

/** Levels further apart than this are different storeys / not reachable in one step. */
const MAX_LEVEL_DIFFERENCE_M = 0.5;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Closest point of an area (plan view) to x/z, with the floor height there. */
export function closestPointInArea(area: WalkArea, x: number, z: number): WalkPosition {
  if (area.kind === 'floor') {
    const cx = clamp(x, area.minX, area.maxX);
    const cz = clamp(z, area.minZ, area.maxZ);
    const t = (cz - area.minZ) / (area.maxZ - area.minZ);
    return { x: cx, y: area.yAtMinZ + (area.yAtMaxZ - area.yAtMinZ) * t, z: cz };
  }

  let best: WalkPosition = { x, y: 0, z };
  let bestDistance = Infinity;
  for (let i = 1; i < area.path.length; i++) {
    const [ax, ay, az] = area.path[i - 1]!;
    const [bx, by, bz] = area.path[i]!;
    const dx = bx - ax;
    const dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const px = ax + dx * t;
    const pz = az + dz * t;
    const distance = Math.hypot(x - px, z - pz);
    if (distance < bestDistance) {
      bestDistance = distance;
      const k = distance > area.halfWidthM ? area.halfWidthM / distance : 1;
      best = { x: px + (x - px) * k, y: ay + (by - ay) * t, z: pz + (z - pz) * k };
    }
  }
  return best;
}

export interface WalkResult extends WalkPosition {
  sceneId: SceneDefinition['id'];
  areaId: string;
}

/**
 * Moves towards (toX, toZ) and returns the nearest walkable position, which makes the visitor slide along walls.
 * `currentSceneId` wins where areas of two scenes overlap, so the active scene does not flicker on a threshold.
 */
export function resolveWalk(
  registry: readonly SceneDefinition[],
  from: WalkPosition,
  toX: number,
  toZ: number,
  currentSceneId: SceneDefinition['id'],
): WalkResult | null {
  let best: WalkResult | null = null;
  let bestScore = Infinity;
  for (const scene of registry) {
    for (const area of scene.walkAreas) {
      const p = closestPointInArea(area, toX, toZ);
      const levelDifference = Math.abs(p.y - from.y);
      if (levelDifference > MAX_LEVEL_DIFFERENCE_M) continue;
      const score =
        Math.hypot(p.x - toX, p.z - toZ) + levelDifference * 1e-3 + (scene.id === currentSceneId ? 0 : 1e-3);
      if (score < bestScore) {
        bestScore = score;
        best = { ...p, sceneId: scene.id, areaId: area.id };
      }
    }
  }
  return best;
}
