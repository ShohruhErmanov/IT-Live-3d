import { MathUtils } from 'three';
import { guide } from '../guide/guide';
import type { Doorway } from '../guide/guide-walker';
import { visitor } from '../navigation/visitor';
import type { DoorLeaf } from './prepare-module';

/** How far the leaves that can be seen stand open. The guide waits for them; a door that is not drawn stops nobody. */
export const doorways = new Map<DoorLeaf, Doorway>();

interface Walker {
  x: number;
  z: number;
  velocityX: number;
  velocityZ: number;
}

/** Someone who stands this close wants to pass. */
const NEAR_M = 1.1;
/** Nobody closes a door on a person. */
const INSIDE_M = 0.8;
/** People who walk past at a larger distance are not going through. */
const PASSING_M = 0.8;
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
  if (distance < INSIDE_M) return true;
  if (distance > APPROACH_M) return false;
  const speed = Math.hypot(walker.velocityX, walker.velocityZ);
  if (speed < 0.2) return distance < NEAR_M;
  const towards = (dx * walker.velocityX + dz * walker.velocityZ) / speed;
  const beside = Math.abs(dx * walker.velocityZ - dz * walker.velocityX) / speed;
  return towards > 0 && beside < PASSING_M;
}

/** The module with these doors is no longer shown. */
export function forgetDoors(doors: readonly DoorLeaf[]): void {
  for (const door of doors) doorways.delete(door);
}

/** Moves every leaf a little towards open or closed. Returns true while something still moves. */
export function swingDoors(doors: readonly DoorLeaf[], dt: number): boolean {
  let moving = false;
  for (const door of doors) {
    const { hinge, middle, openAngle } = door;
    const [x, z] = middle;
    const target = isDoorNeeded(visitor, x, z) || guide.needsDoor(x, z) ? openAngle : 0;
    doorways.set(door, { x, z, open: Math.abs(hinge.rotation.y / openAngle) });
    if (Math.abs(hinge.rotation.y - target) < 0.002) {
      hinge.rotation.y = target;
      continue;
    }
    hinge.rotation.y = MathUtils.damp(hinge.rotation.y, target, target === 0 ? 2.5 : 5, dt);
    moving = true;
  }
  return moving;
}
