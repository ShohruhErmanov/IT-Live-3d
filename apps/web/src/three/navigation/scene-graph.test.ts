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
    expect(getEntryPoint(INITIAL_LOCATION).id).toBe('street');
  });

  it('resolves exits to valid entry points in the target scene', () => {
    const target = resolveExit('hall', 'door-study-room');
    expect(target).toEqual({ sceneId: 'study-room', entryPointId: 'from-hall' });
    expect(() => getEntryPoint(target)).not.toThrow();
  });

  it('every scene is reachable from every other scene', () => {
    for (const id of SCENE_IDS) expect(allScenesReachableFrom(id)).toBe(true);
  });

  it('routes from the street to a room pass the stairs and the hall', () => {
    expect(findRoute('academy-exterior', 'kitchen')).toEqual([
      'academy-exterior',
      'staircase',
      'hall',
      'kitchen',
    ]);
  });

  it('rejects unknown exits', () => {
    expect(() => resolveExit('hall', 'secret-door')).toThrow();
  });
});
