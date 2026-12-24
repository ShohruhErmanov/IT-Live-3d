/** Walking intent shared between the on-screen joystick and the frame loop. Plain object: it must not re-render React. */
export interface WalkInput {
  /** -1 … 1, positive = forward. */
  forward: number;
  /** -1 … 1, positive = right. */
  side: number;
}

export const walkInput: WalkInput = { forward: 0, side: 0 };

const listeners = new Set<() => void>();

/** The frame loop renders on demand, so a new intent has to wake it up. */
export function setWalkInput(forward: number, side: number): void {
  walkInput.forward = forward;
  walkInput.side = side;
  listeners.forEach((wake) => wake());
}

export function onWalkInput(wake: () => void): () => void {
  listeners.add(wake);
  return () => listeners.delete(wake);
}

const DEAD_ZONE = 0.12;

/** Converts the position of the joystick knob (-1 … 1 per axis, y down) to walking intent with a round limit. */
export function joystickToInput(x: number, y: number): WalkInput {
  const length = Math.hypot(x, y);
  if (length < DEAD_ZONE) return { forward: 0, side: 0 };
  const strength = Math.min(1, (length - DEAD_ZONE) / (1 - DEAD_ZONE));
  return { forward: (-y / length) * strength + 0, side: (x / length) * strength + 0 };
}
