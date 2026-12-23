import { describe, expect, it } from 'vitest';
import { SCENE_IDS } from '@itla/shared-types';
import { SCENE_REGISTRY, getScene } from './registry.js';
import { validateSceneRegistry } from './validate.js';

describe('scene registry', () => {
  it('is structurally valid', () => {
    expect(validateSceneRegistry(SCENE_REGISTRY)).toEqual([]);
  });

  it('registers every scene id exactly once', () => {
    expect(SCENE_REGISTRY.map((s) => s.id).sort()).toEqual([...SCENE_IDS].sort());
  });

  it('marks all dimensions as provisional until the academy supplies a measurement', () => {
    expect(SCENE_REGISTRY.every((s) => s.dimensions.provisional)).toBe(true);
  });

  it('every exit has a way back', () => {
    for (const scene of SCENE_REGISTRY) {
      for (const exit of scene.exits) {
        expect(getScene(exit.toScene).exits.some((e) => e.toScene === scene.id)).toBe(true);
      }
    }
  });

  it('detects broken exits', () => {
    const hall = getScene('hall');
    const broken = [
      ...SCENE_REGISTRY.filter((s) => s.id !== 'hall'),
      { ...hall, exits: [{ id: 'door-x', toScene: 'kitchen' as const, toEntryPoint: 'nowhere' }] },
    ];
    const issues = validateSceneRegistry(broken);
    expect(issues.some((i) => i.message.includes('missing entry point'))).toBe(true);
  });

  it('detects entry points that float or stand outside the walking space', () => {
    const hall = getScene('hall');
    const [first, ...rest] = hall.entryPoints;
    const broken = [
      ...SCENE_REGISTRY.filter((s) => s.id !== 'hall'),
      { ...hall, entryPoints: [{ ...first!, position: [0, 9, 0] as [number, number, number] }, ...rest] },
    ];
    expect(validateSceneRegistry(broken).some((i) => i.message.includes('walk area'))).toBe(true);
  });
});
