import { getScene } from '@itla/scene-config';
import { directionTo } from '../interaction/pick';
import { nearestTurn } from './route-follower';
import type { Destination } from './scene-graph';

/** How far from the middle of the picture something may be, as a share of half its width. */
const EDGE_SHARE = 0.6;

/**
 * Turns the view at a tour stop just far enough that a place is in the picture, also on phones: the receptionist beside
 * the visitor, or what she points at.
 */
export function includeInView(
  to: Destination,
  place: readonly [number, number, number],
  aspect: number,
): Destination {
  const halfHeight = (getScene(to.sceneId).camera.fovDeg * Math.PI) / 360;
  const allowed = Math.atan(Math.tan(halfHeight) * aspect) * EDGE_SHARE;
  const [x, y, z] = to.position;
  const off = nearestTurn(directionTo({ x, y, z }, place).yaw, to.yaw) - to.yaw;
  const turn = Math.sign(off) * Math.max(0, Math.abs(off) - allowed);
  return turn === 0 ? to : { ...to, yaw: to.yaw + turn };
}
