import { describe, expect, it, vi } from 'vitest';
import { joystickToInput, onWalkInput, setWalkInput, walkInput } from './walk-input';

describe('joystick', () => {
  it('maps up to forward and right to the side', () => {
    expect(joystickToInput(0, -1)).toEqual({ forward: 1, side: 0 });
    expect(joystickToInput(1, 0)).toEqual({ forward: 0, side: 1 });
    expect(joystickToInput(0, 1).forward).toBe(-1);
  });

  it('ignores a resting thumb and grows from the edge of the dead zone', () => {
    expect(joystickToInput(0.05, 0.05)).toEqual({ forward: 0, side: 0 });
    expect(joystickToInput(0, -0.13).forward).toBeLessThan(0.05);
  });

  it('is never faster in the diagonal', () => {
    const { forward, side } = joystickToInput(1, -1);
    expect(Math.hypot(forward, side)).toBeCloseTo(1);
  });

  it('wakes the frame loop until the subscription ends', () => {
    const wake = vi.fn();
    const stop = onWalkInput(wake);
    setWalkInput(1, 0);
    expect(walkInput.forward).toBe(1);
    stop();
    setWalkInput(0, 0);
    expect(wake).toHaveBeenCalledTimes(1);
  });
});
