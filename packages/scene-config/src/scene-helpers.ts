import type { Interaction, InteractiveObject, QualityBudget, SceneDefinition, WalkArea } from './schema.js';

/**
 * Building blocks of the scene registry. Positions are written in plan coordinates (x = east, y = north, as in
 * blender/scripts/itla_lib/plan.py) so that they can be compared with the Blender source; the helpers convert them to
 * glTF space (x, height, -y).
 */

const ROUND = 1000;
export const r = (v: number) => Math.round(v * ROUND) / ROUND + 0;

export const RISER = 0.1652;
/** Finished floor level of the academy (upper floor). */
export const F = r(RISER * 23);

export function floor(
  id: string,
  [x0, x1]: [number, number],
  [y0, y1]: [number, number],
  south: number,
  north = south,
): WalkArea {
  return {
    kind: 'floor',
    id,
    minX: x0,
    maxX: x1,
    minZ: r(-y1),
    maxZ: r(-y0),
    yAtMinZ: north,
    yAtMaxZ: south,
  };
}

export function entry(
  id: string,
  [x, y]: [number, number],
  height: number,
  yawDeg: number,
  pitchDeg = 0,
): SceneDefinition['entryPoints'][number] {
  return { id, position: [x, r(height), r(-y)], yawDeg, pitchDeg };
}

/** Entry point on the upper floor that looks towards another point of the plan. */
export function view(
  id: string,
  [x, y]: [number, number],
  [towardsX, towardsY]: [number, number],
  pitchDeg = 0,
): SceneDefinition['entryPoints'][number] {
  const yawDeg = Math.round((Math.atan2(x - towardsX, towardsY - y) * 180) / Math.PI);
  return entry(id, [x, y], F, yawDeg, pitchDeg);
}

/** Place to stand on the upper floor. */
export const at = (x: number, y: number): [number, number, number] => [x, F, r(-y)];

/** `height` is measured from the street level, like every height in the model. */
export function object(
  id: string,
  kind: InteractiveObject['kind'],
  [x, y]: [number, number],
  height: number,
  description: string,
  interaction?: Interaction,
  markerOffsetM?: number,
): InteractiveObject {
  return {
    id,
    kind,
    description,
    position: [x, r(height), r(-y)],
    ...(interaction && { interaction }),
    ...(markerOffsetM !== undefined && { markerOffsetM }),
  };
}

/** Height of the name signs on the glass doors. */
export const SIGN = F + 1.58;

/** Marker position that leaves the sign readable. */
export const BELOW_SIGN = -0.17;

export const roomFront = (roomId: string, reachM = 2.6): Interaction => ({
  type: 'room',
  roomId,
  reachM,
  fovDeg: 32,
});
export const through = (exitId: string, reachM = 2.4): Interaction => ({ type: 'exit', exitId, reachM });

/**
 * The upper floor is made of glass, so the hall sees into every room. Draw calls are those of all its modules together; what
 * lies outside the view is skipped by the renderer.
 */
export const INTERIOR_BUDGET: { desktop: QualityBudget; mobile: QualityBudget } = {
  desktop: { triangles: 500_000, drawCalls: 280, textureMemoryMB: 256, transferSizeMB: 25 },
  mobile: { triangles: 160_000, drawCalls: 270, textureMemoryMB: 96, transferSizeMB: 10 },
};

export const INTERIOR_CAMERA: SceneDefinition['camera'] = {
  mode: 'first-person',
  fovDeg: 60,
  near: 0.05,
  far: 200,
  eyeHeightM: 1.6,
};

export const INTERIOR_LIGHTING: SceneDefinition['lighting'] = {
  strategy: 'baked-lightmap',
  environmentMap: 'procedural/room',
  shadows: 'baked-only',
};
