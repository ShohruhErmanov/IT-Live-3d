import { describe, expect, it } from 'vitest';
import { SCENE_IDS } from '@itla/shared-types';
import {
  INITIAL_LOCATION,
  allScenesReachableFrom,
  findRoute,
  getEntryPoint,
  resolveExit,
} from './scene-graph';

describe('scene graph', () => {
  it('starts at a valid entry point', () => {
    expect(getEntryPoint(INITIAL_LOCATION).id).toBe('main-entrance');
  });

  it('resolves exits to valid entry points in the target scene', () => {
    const target = resolveExit('reception', 'door-frontend-lab');
    expect(target).toEqual({ sceneId: 'frontend-lab', entryPointId: 'from-reception' });
    expect(() => getEntryPoint(target)).not.toThrow();
  });

  it('every scene is reachable from every other scene', () => {
    for (const id of SCENE_IDS) expect(allScenesReachableFrom(id)).toBe(true);
  });

  it('routes between labs go through reception', () => {
    expect(findRoute('frontend-lab', 'cybersecurity-lab')).toEqual([
      'frontend-lab',
      'reception',
      'cybersecurity-lab',
    ]);
  });

  it('rejects unknown exits', () => {
    expect(() => resolveExit('reception', 'secret-door')).toThrow();
  });
});
