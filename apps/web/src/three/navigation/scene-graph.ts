import type { SceneId } from '@itla/shared-types';
import { SCENE_REGISTRY, getScene, type SceneDefinition } from '@itla/scene-config';

/**
 * Pure navigation logic derived from the scene registry (no React, no three.js) so it can be unit-tested and reused by
 * the guided-tour controller and the AI action dispatcher (Phase 04/05).
 */
export interface SceneLocation {
  sceneId: SceneId;
  entryPointId: string;
}

export const INITIAL_LOCATION: SceneLocation = {
  sceneId: 'academy-exterior',
  entryPointId: 'street',
};

export function resolveExit(from: SceneId, exitId: string): SceneLocation {
  const exit = getScene(from).exits.find((e) => e.id === exitId);
  if (!exit) throw new Error(`Scene "${from}" has no exit "${exitId}"`);
  return { sceneId: exit.toScene, entryPointId: exit.toEntryPoint };
}

export function getEntryPoint(location: SceneLocation): SceneDefinition['entryPoints'][number] {
  const scene = getScene(location.sceneId);
  const entry = scene.entryPoints.find((e) => e.id === location.entryPointId);
  if (!entry) throw new Error(`Scene "${location.sceneId}" has no entry point "${location.entryPointId}"`);
  return entry;
}

/** Shortest path (in number of room transitions) between two scenes — used by guided tours / NAVIGATE_TO_ROOM. */
export function findRoute(from: SceneId, to: SceneId): SceneId[] | null {
  const queue: SceneId[][] = [[from]];
  const seen = new Set<SceneId>([from]);
  while (queue.length > 0) {
    const path = queue.shift()!;
    const current = path[path.length - 1]!;
    if (current === to) return path;
    for (const exit of getScene(current).exits) {
      if (!seen.has(exit.toScene)) {
        seen.add(exit.toScene);
        queue.push([...path, exit.toScene]);
      }
    }
  }
  return null;
}

export function allScenesReachableFrom(start: SceneId): boolean {
  return SCENE_REGISTRY.every((s) => findRoute(start, s.id) !== null);
}
