import type { SceneId } from '@itla/shared-types';

/**
 * Where the visitor is right now. Written once per frame by WalkControls, read by doors, object markers and later by the
 * assistant character. Per-frame values stay out of the store (docs/FRONTEND_STATE.md).
 */
export const visitor = {
  sceneId: 'academy-exterior' as SceneId,
  /** Eye position. */
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  velocityX: 0,
  velocityZ: 0,
};
