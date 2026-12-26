import { SCENE_REGISTRY, resolveWalk, type WalkPosition } from '@itla/scene-config';
import type { RoomId, SceneId } from '@itla/shared-types';

/** On the upper flight of the stairs. The wall between the two flights hides it from everywhere outdoors. */
const BEHIND_THE_WALL = { x: -2.1, y: 2.7, z: 3.18 } as const;
/** From there the stairs go down towards -X. */
const DOWNSTAIRS = -Math.PI / 2;
/** Places lower than this are at the entrance. */
const ENTRANCE_M = 1;

/** On the porch, a few steps in front of the visitor. */
const HEARD_FROM_M = 4;

/**
 * She is close enough to begin. At the entrance she says hello while she comes out of the door, as people do; at all other
 * stops both walk there together, and she speaks when she stands.
 */
export const isWithinHearing = (roomId: RoomId, remaining: number): boolean =>
  remaining === 0 || (roomId === 'entrance' && remaining < HEARD_FROM_M);

/**
 * Where she may begin her way down to a visitor outdoors. Everything before this place is out of their sight, so the walk
 * through the hall would only be waiting time. Null = the visitor could notice it, or it would not save anything.
 */
export function unseenStart(
  guide: WalkPosition,
  target: WalkPosition,
  visitorScene: SceneId,
): { at: WalkPosition; facing: number } | null {
  if (visitorScene !== 'academy-exterior' || target.y > ENTRANCE_M || guide.y <= BEHIND_THE_WALL.y + 0.1)
    return null;
  const { x, z } = BEHIND_THE_WALL;
  const floor = resolveWalk(SCENE_REGISTRY, BEHIND_THE_WALL, x, z, 'staircase');
  return floor && { at: { x: floor.x, y: floor.y, z: floor.z }, facing: DOWNSTAIRS };
}
