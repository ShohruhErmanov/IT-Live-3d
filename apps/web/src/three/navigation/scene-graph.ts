import type { SceneId } from '@itla/shared-types';
import {
  SCENE_REGISTRY,
  getRoom,
  getScene,
  type InteractiveObject,
  type SceneDefinition,
} from '@itla/scene-config';
import { directionTo } from '../interaction/pick';

/**
 * Pure navigation logic derived from the scene registry (no React, no three.js) so it can be unit-tested and reused by
 * the guided-tour controller and the AI action dispatcher (Phase 04/05).
 */
export interface SceneLocation {
  sceneId: SceneId;
  entryPointId: string;
}

/** Where to stand and where to look; angles in radians. */
export interface Destination {
  sceneId: SceneId;
  position: readonly [number, number, number];
  yaw: number;
  pitch: number;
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

export function destinationOf(location: SceneLocation): Destination {
  const { position, yawDeg, pitchDeg } = getEntryPoint(location);
  const rad = Math.PI / 180;
  return { sceneId: location.sceneId, position, yaw: yawDeg * rad, pitch: pitchDeg * rad };
}

/** Place from which an object is used: its own viewing place, or the arrival point of its room. */
export function placeForObject(sceneId: SceneId, object: InteractiveObject): Destination {
  const { interaction } = object;
  if (interaction?.type === 'exit') return destinationOf(resolveExit(sceneId, interaction.exitId));
  if (interaction?.type === 'room') {
    const { entryPointId } = getRoom(interaction.roomId);
    return destinationOf({ sceneId, entryPointId });
  }
  if (!interaction) throw new Error(`Object "${object.id}" cannot be used`);
  const [x, y, z] = interaction.standAt;
  const eye = { x, y: y + getScene(sceneId).camera.eyeHeightM, z };
  return { sceneId, position: interaction.standAt, ...directionTo(eye, object.position) };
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
