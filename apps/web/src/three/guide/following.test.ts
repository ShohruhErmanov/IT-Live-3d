import { describe, expect, it } from 'vitest';
import { followingSpeed, guideLead } from './following';

const way = { distance: 2.5, lead: 2.4, guideRemaining: 7.5, canBePassed: true };

describe('a visitor who is led', () => {
  it('follows at full speed and stops before running into the guide', () => {
    expect(followingSpeed(way)).toBe(1);
    expect(followingSpeed({ ...way, distance: 1 })).toBe(0);
  });

  it('lets the guide go first', () => {
    expect(followingSpeed({ ...way, lead: -0.5 })).toBe(0);
    expect(followingSpeed({ ...way, lead: 0.2, distance: 1 })).toBe(0);
    // A narrow corridor is no place to wait.
    expect(followingSpeed({ ...way, lead: -0.5, canBePassed: false })).toBe(1);
  });

  it('does not wait for a guide who has arrived or is far away', () => {
    expect(followingSpeed({ ...way, distance: 1, guideRemaining: 0 })).toBe(1);
    expect(followingSpeed({ ...way, distance: 20, lead: -25, guideRemaining: 30 })).toBe(1);
  });

  it('knows who is in front although her place lies deeper in the room', () => {
    // Side by side in the corridor; she has two metres more to go.
    expect(guideLead(6, 8, 2)).toBe(0);
    expect(guideLead(6, 7, 2)).toBe(1);
  });
});
