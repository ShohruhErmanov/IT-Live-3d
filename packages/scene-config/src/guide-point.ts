import type { RoomId } from '@itla/shared-types';
import { getScene } from './registry.js';
import { getRoom } from './rooms.js';
import { GUIDED_TOUR } from './tour.js';
import { closestPointInArea, type WalkPosition } from './walk.js';

export type GuidePointProblem = 'no-tour-stop' | 'not-on-the-floor' | 'too-close' | 'too-far';

/** Closer, and the guide would fill the picture; further away, and nobody would feel spoken to. */
const DISTANCE_M = { min: 0.9, max: 4 } as const;

/** Free floor at a place of the room where the guide may stand during the explanation, or what speaks against it. */
export function guidePoint(roomId: RoomId, x: number, z: number): WalkPosition | GuidePointProblem {
  const stop = GUIDED_TOUR.find((candidate) => candidate.roomId === roomId);
  if (!stop) return 'no-tour-stop';
  const scene = getScene(getRoom(roomId).sceneId);
  const visitor = scene.entryPoints.find((entry) => entry.id === stop.entryPointId)!.position;
  const place = scene.walkAreas
    .map((area) => closestPointInArea(area, x, z))
    .find((p) => Math.hypot(p.x - x, p.z - z) < 0.01 && Math.abs(p.y - visitor[1]) < 0.6);
  if (!place) return 'not-on-the-floor';
  const distance = Math.hypot(x - visitor[0], z - visitor[2]);
  if (distance < DISTANCE_M.min) return 'too-close';
  return distance > DISTANCE_M.max ? 'too-far' : place;
}
