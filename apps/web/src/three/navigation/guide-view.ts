import { getScene } from '@itla/scene-config';
import { directionTo } from '../interaction/pick';
import { nearestTurn } from './route-follower';
import type { Destination } from './scene-graph';

/** How far from the middle of the picture the receptionist may stand, as a share of half its width. */
const EDGE_SHARE = 0.6;

/** Turns the view at a tour stop just far enough that the receptionist beside it is in the picture, also on phones. */
export function includeGuide(
  to: Destination,
  guideAt: readonly [number, number, number],
  aspect: number,
): Destination {
  const halfHeight = (getScene(to.sceneId).camera.fovDeg * Math.PI) / 360;
  const allowed = Math.atan(Math.tan(halfHeight) * aspect) * EDGE_SHARE;
  const [x, y, z] = to.position;
  const off = nearestTurn(directionTo({ x, y, z }, guideAt).yaw, to.yaw) - to.yaw;
  const turn = Math.sign(off) * Math.max(0, Math.abs(off) - allowed);
  return turn === 0 ? to : { ...to, yaw: to.yaw + turn };
}
