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

  it('marks all dimensions as provisional until the real floor plan exists', () => {
    expect(SCENE_REGISTRY.every((s) => s.dimensions.provisional)).toBe(true);
  });

  it('every interior room can return to reception', () => {
    for (const scene of SCENE_REGISTRY.filter((s) => s.kind === 'interior' && s.id !== 'reception')) {
      expect(scene.exits.some((e) => e.toScene === 'reception')).toBe(true);
    }
  });

  it('detects broken exits', () => {
    const reception = getScene('reception');
    const broken = [
      ...SCENE_REGISTRY.filter((s) => s.id !== 'reception'),
      { ...reception, exits: [{ id: 'door-x', toScene: 'frontend-lab' as const, toEntryPoint: 'nowhere' }] },
    ];
    const issues = validateSceneRegistry(broken);
    expect(issues.some((i) => i.message.includes('missing entry point'))).toBe(true);
  });
});
