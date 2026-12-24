import type { InteractiveObject, SceneDefinition } from '@itla/scene-config';

interface Eye {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

const EYE_HEIGHT_M = 1.6;

/** Half angle of the cone in which an object counts as "in front of the visitor". */
const VIEW_ANGLE = (32 * Math.PI) / 180;

export function distanceTo(eye: Pick<Eye, 'x' | 'y' | 'z'>, [x, y, z]: readonly [number, number, number]) {
  return Math.hypot(x - eye.x, y - eye.y, z - eye.z);
}

/** Angle between the view direction and the object, in radians. */
export function angleTo(eye: Eye, object: Pick<InteractiveObject, 'position'>): number {
  const [x, y, z] = object.position;
  const length = distanceTo(eye, object.position);
  if (length === 0) return 0;
  const cos = Math.cos(eye.pitch);
  const dot =
    (-Math.sin(eye.yaw) * cos * (x - eye.x) +
      Math.sin(eye.pitch) * (y - eye.y) -
      Math.cos(eye.yaw) * cos * (z - eye.z)) /
    length;
  return Math.acos(Math.min(1, Math.max(-1, dot)));
}

/** A sign is not usable from behind or from right below it. */
const FRONT_ANGLE = (55 * Math.PI) / 180;

/** In reach, and seen from about the same side as from the place that belongs to the object. */
export function isUsableFrom(eye: Pick<Eye, 'x' | 'y' | 'z'>, object: InteractiveObject): boolean {
  const { interaction, position } = object;
  const distance = distanceTo(eye, position);
  if (!interaction || distance > interaction.reachM) return false;
  if (interaction.type !== 'inspect' || distance === 0) return true;
  const [x, y, z] = position;
  const [sx, sy, sz] = interaction.standAt;
  const front = { x: sx - x, y: sy + EYE_HEIGHT_M - y, z: sz - z };
  const dot = (eye.x - x) * front.x + (eye.y - y) * front.y + (eye.z - z) * front.z;
  return dot / (distance * Math.hypot(front.x, front.y, front.z)) > Math.cos(FRONT_ANGLE);
}

/** The object the visitor most likely means: in reach and closest to the middle of the view. */
export function pickObject(
  objects: SceneDefinition['interactiveObjects'],
  eye: Eye,
): InteractiveObject | null {
  let best: InteractiveObject | null = null;
  let bestAngle = VIEW_ANGLE;
  for (const object of objects) {
    if (!isUsableFrom(eye, object)) continue;
    const angle = angleTo(eye, object);
    if (angle < bestAngle) {
      bestAngle = angle;
      best = object;
    }
  }
  return best;
}

/** View direction from a point towards an object, in radians. */
export function directionTo(
  eye: Pick<Eye, 'x' | 'y' | 'z'>,
  [x, y, z]: readonly [number, number, number],
): { yaw: number; pitch: number } {
  const run = Math.hypot(x - eye.x, z - eye.z);
  return { yaw: Math.atan2(eye.x - x, eye.z - z), pitch: Math.atan2(y - eye.y, run) };
}

/** Where the marker of an object is drawn and clicked. */
export function markerPosition({ position, markerOffsetM = 0 }: InteractiveObject): [number, number, number] {
  return [position[0], position[1] + markerOffsetM, position[2]];
}
