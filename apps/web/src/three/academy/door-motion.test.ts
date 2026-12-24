import { Group } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { visitor } from '../navigation/visitor';
import { isDoorNeeded, swingDoors } from './door-motion';

const standing = { x: 0, z: 2.4, velocityX: 0, velocityZ: 0 };

describe('doors', () => {
  afterEach(() => Object.assign(visitor, { x: 0, z: 0, velocityX: 0, velocityZ: 0 }));

  it('open for someone who walks towards them', () => {
    expect(isDoorNeeded({ ...standing, velocityZ: -1.5 }, 0, 0)).toBe(true);
    expect(isDoorNeeded({ ...standing, z: 1 }, 0, 0)).toBe(true);
  });

  it('stay closed for someone who reads the sign, leaves or is far away', () => {
    expect(isDoorNeeded(standing, 0, 0)).toBe(false);
    expect(isDoorNeeded({ ...standing, velocityZ: 1.5 }, 0, 0)).toBe(false);
    expect(isDoorNeeded({ ...standing, z: 6, velocityZ: -1.5 }, 0, 0)).toBe(false);
  });

  it('swing fully open in under a second and close again', () => {
    const leaf = { doorId: 'kitchen-door', hinge: new Group(), openAngle: Math.PI / 2 };
    Object.assign(visitor, { x: -7, z: -0.9 });
    for (let i = 0; i < 60; i++) swingDoors([leaf], 1 / 60);
    expect(leaf.hinge.rotation.y).toBeGreaterThan(1.5);
    visitor.x = 0;
    let frames = 0;
    while (swingDoors([leaf], 1 / 60) && frames < 600) frames++;
    expect(leaf.hinge.rotation.y).toBe(0);
    expect(frames).toBeLessThan(300);
  });
});
