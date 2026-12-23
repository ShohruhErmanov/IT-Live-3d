/** Walking intent shared between the on-screen buttons and the frame loop. Plain object: it must not re-render React. */
export interface WalkInput {
  /** -1 … 1, positive = forward. Set by the on-screen buttons. */
  buttonForward: number;
}

export const walkInput: WalkInput = { buttonForward: 0 };

const listeners = new Set<() => void>();

/** The frame loop renders on demand, so a new intent has to wake it up. */
export function setButtonForward(value: number): void {
  walkInput.buttonForward = value;
  listeners.forEach((wake) => wake());
}

export function onWalkInput(wake: () => void): () => void {
  listeners.add(wake);
  return () => listeners.delete(wake);
}
