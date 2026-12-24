import { MathUtils } from 'three';
import { visitor } from '../navigation/visitor';
import type { DoorLeaf } from './prepare-module';

/** Middle of each doorway in plan. */
const DOORWAYS: Record<string, readonly [x: number, z: number]> = {
  'main-entrance': [-2.03, 7.87],
  'kitchen-door': [-7.54, -0.95],
};

interface Walker {
  x: number;
  z: number;
  velocityX: number;
  velocityZ: number;
}

/** Someone this close is about to pass. */
const NEAR_M = 1.5;
/** Someone walking towards the door from here gets it opened in time. */
const APPROACH_M = 3.2;

/**
 * Doors open for people who walk towards them, not for people who stand in front and read the sign.
 * `x`/`z` is the middle of the doorway.
 */
export function isDoorNeeded(walker: Walker, x: number, z: number): boolean {
  const dx = x - walker.x;
  const dz = z - walker.z;
  const distance = Math.hypot(dx, dz);
  if (distance < NEAR_M) return true;
  if (distance > APPROACH_M) return false;
  const towards = (dx * walker.velocityX + dz * walker.velocityZ) / distance;
  return towards > 0.4;
}

/** Moves every leaf a little towards open or closed. Returns true while something still moves. */
export function swingDoors(doors: readonly DoorLeaf[], dt: number): boolean {
  let moving = false;
  for (const { doorId, hinge, openAngle } of doors) {
    const doorway = DOORWAYS[doorId];
    const target = doorway && isDoorNeeded(visitor, ...doorway) ? openAngle : 0;
    if (Math.abs(hinge.rotation.y - target) < 0.002) {
      hinge.rotation.y = target;
      continue;
    }
    hinge.rotation.y = MathUtils.damp(hinge.rotation.y, target, target === 0 ? 2.5 : 5, dt);
    moving = true;
  }
  return moving;
}
