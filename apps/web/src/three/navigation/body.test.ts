import { describe, expect, it } from 'vitest';
import { applyGravity, type Fall } from './body';

const DT = 1 / 60;

describe('gravity', () => {
  it('lets the visitor fall to the floor and stop there', () => {
    let body: Fall = { y: 1, speed: 0 };
    let frames = 0;
    while (body.y > 0 && frames < 600) {
      body = applyGravity(body, 0, DT);
      frames++;
    }
    expect(body.y).toBe(0);
    // Free fall from 1 m takes 0.45 s.
    expect(frames * DT).toBeCloseTo(0.45, 1);
    body = applyGravity(applyGravity(body, 0, DT), 0, DT);
    expect(body.y).toBe(0);
  });

  it('lifts the visitor onto a step without a jump and never lets them sink', () => {
    let body: Fall = { y: 0, speed: 0 };
    body = applyGravity(body, 0.165, DT);
    expect(body.y).toBeGreaterThan(0);
    expect(body.y).toBeLessThan(0.165);
    for (let i = 0; i < 10; i++) body = applyGravity(body, 0.165, DT);
    expect(body.y).toBe(0.165);
    expect(applyGravity({ y: 0, speed: 0 }, 1, DT).y).toBeCloseTo(0.8);
  });

  it('keeps contact with the floor on a downward flight', () => {
    let body: Fall = { y: 3.8, speed: 0 };
    let floor = 3.8;
    let gap = 0;
    for (let i = 0; i < 120; i++) {
      floor -= 1.1 * DT;
      body = applyGravity(body, floor, DT);
      gap = Math.max(gap, body.y - floor);
    }
    expect(gap).toBeLessThan(0.07);
    expect(body.y - floor).toBeLessThan(0.001);
  });

  it('does nothing when no time passes', () => {
    expect(applyGravity({ y: 2, speed: 0 }, 0, 0)).toEqual({ y: 2, speed: 0 });
  });
});
