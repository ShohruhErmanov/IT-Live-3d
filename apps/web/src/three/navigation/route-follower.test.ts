import { describe, expect, it } from 'vitest';
import { RouteFollower, nearestTurn } from './route-follower';

const p = (x: number, z: number, y = 0) => ({ x, y, z });

describe('route follower', () => {
  it('arrives at the end, starts and stops softly and never exceeds the speed', () => {
    const follower = new RouteFollower([p(0, 0), p(0, -5), p(4, -5)]);
    const dt = 1 / 60;
    let last = { x: 0, z: 0 };
    const speeds: number[] = [];
    let step = follower.advance(2, dt);
    for (let i = 0; i < 1200 && step.remaining > 0; i++) {
      speeds.push(Math.hypot(step.x - last.x, step.z - last.z) / dt);
      last = step;
      step = follower.advance(2, dt);
    }
    expect(step).toMatchObject({ x: 4, z: -5, remaining: 0 });
    expect(Math.max(...speeds)).toBeLessThan(2.01);
    expect(speeds[0]).toBeLessThan(0.1);
    expect(speeds.at(-1)).toBeLessThan(0.3);
  });

  it('looks along the way and into the next corner', () => {
    const follower = new RouteFollower([p(0, 0), p(0, -5), p(4, -5)]);
    expect(follower.advance(2, 0.01).yaw).toBeCloseTo(0);
    let step = follower.advance(2, 0.02);
    while (step.remaining > 4.5) step = follower.advance(2, 0.02);
    // Turning right means a negative angle.
    expect(step.yaw).toBeLessThan(-0.3);
    expect(step.yaw).toBeGreaterThan(-Math.PI / 2);
  });

  it('looks up on rising stairs', () => {
    expect(new RouteFollower([p(0, 0), p(0, -3, 2)]).advance(1, 0.1).pitch).toBeGreaterThan(0.1);
  });

  it('survives a route without length', () => {
    const step = new RouteFollower([p(1, 1)]).advance(1, 0.1);
    expect(step).toMatchObject({ x: 1, z: 1, remaining: 0 });
  });

  it('takes the short way round when turning', () => {
    expect(nearestTurn(Math.PI * 1.9, 0)).toBeCloseTo(-Math.PI * 0.1);
    expect(nearestTurn(0.2, Math.PI * 4)).toBeCloseTo(Math.PI * 4 + 0.2);
  });
});
