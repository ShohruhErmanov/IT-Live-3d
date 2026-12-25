import { Group } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { visitor } from '../navigation/visitor';
import { guide } from '../guide/guide';
import { doorways, forgetDoors, isDoorNeeded, swingDoors } from './door-motion';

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

  it('stay closed for someone who walks past them along the wall', () => {
    expect(isDoorNeeded({ x: -2, z: 1, velocityX: 1.8, velocityZ: 0 }, 0, 0)).toBe(false);
    expect(isDoorNeeded({ x: -0.4, z: 1, velocityX: 1.8, velocityZ: 0 }, 0, 0)).toBe(false);
  });

  it('open for the guide and tell her how far', () => {
    const leaf = { doorId: 'a', hinge: new Group(), middle: [50, 50] as const, openAngle: -Math.PI / 2 };
    guide.needsDoor = (x, z) => x === 50 && z === 50;
    swingDoors([leaf], 1 / 60);
    expect(doorways.get(leaf)).toMatchObject({ x: 50, z: 50, open: 0 });
    for (let i = 0; i < 60; i++) swingDoors([leaf], 1 / 60);
    expect(doorways.get(leaf)!.open).toBeGreaterThan(0.95);
    guide.needsDoor = () => false;
    forgetDoors([leaf]);
    expect(doorways.size).toBe(0);
  });

  it('swing fully open in under a second and close again', () => {
    const leaf = {
      doorId: 'kitchen-door',
      hinge: new Group(),
      middle: [-7.54, -0.95] as const,
      openAngle: Math.PI / 2,
    };
    Object.assign(visitor, { x: -7, z: -0.9 });
    for (let i = 0; i < 60; i++) swingDoors([leaf], 1 / 60);
    expect(leaf.hinge.rotation.y).toBeGreaterThan(1.5);
    visitor.x = 0;
    let frames = 0;
    while (swingDoors([leaf], 1 / 60) && frames < 600) frames++;
    expect(leaf.hinge.rotation.y).toBe(0);
    expect(frames).toBeLessThan(300);
    forgetDoors([leaf]);
  });
});
