import { SCENE_IDS } from '@itla/shared-types';
import {
  RoomSchema,
  SceneDefinitionSchema,
  TourStopSchema,
  type QualityBudget,
  type Room,
  type SceneDefinition,
  type TourStop,
} from './schema.js';
import { closestPointInArea } from './walk.js';

export interface RegistryIssue {
  sceneId: string;
  message: string;
}

const BUDGET_KEYS: (keyof QualityBudget)[] = ['triangles', 'drawCalls', 'textureMemoryMB', 'transferSizeMB'];

/**
 * Structural validation of the scene registry. Used by unit tests; academy-model.test.ts additionally checks
 * the walk areas against the exported GLB geometry.
 */
export function validateSceneRegistry(registry: readonly SceneDefinition[]): RegistryIssue[] {
  const issues: RegistryIssue[] = [];
  const byId = new Map<string, SceneDefinition>();

  for (const scene of registry) {
    const parsed = SceneDefinitionSchema.safeParse(scene);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        issues.push({ sceneId: String(scene.id), message: `${issue.path.join('.')}: ${issue.message}` });
      }
    }
    if (byId.has(scene.id)) issues.push({ sceneId: scene.id, message: 'duplicate scene id' });
    byId.set(scene.id, scene);
  }

  for (const id of SCENE_IDS) {
    if (!byId.has(id)) issues.push({ sceneId: id, message: 'scene id has no registry entry' });
  }

  for (const scene of registry) {
    const entryIds = scene.entryPoints.map((e) => e.id);
    if (new Set(entryIds).size !== entryIds.length) {
      issues.push({ sceneId: scene.id, message: 'duplicate entry point id' });
    }
    const objectIds = scene.interactiveObjects.map((o) => o.id);
    if (new Set(objectIds).size !== objectIds.length) {
      issues.push({ sceneId: scene.id, message: 'duplicate interactive object id' });
    }

    for (const { id, interaction } of scene.interactiveObjects) {
      if (interaction?.type === 'exit' && !scene.exits.some((e) => e.id === interaction.exitId)) {
        issues.push({
          sceneId: scene.id,
          message: `object "${id}" uses missing exit "${interaction.exitId}"`,
        });
      }
    }

    for (const exit of scene.exits) {
      const target = byId.get(exit.toScene);
      if (!target) {
        issues.push({
          sceneId: scene.id,
          message: `exit "${exit.id}" targets unknown scene "${exit.toScene}"`,
        });
        continue;
      }
      if (!target.entryPoints.some((e) => e.id === exit.toEntryPoint)) {
        issues.push({
          sceneId: scene.id,
          message: `exit "${exit.id}" targets missing entry point "${exit.toScene}#${exit.toEntryPoint}"`,
        });
      }
    }

    for (const key of BUDGET_KEYS) {
      if (scene.budgets.mobile[key] > scene.budgets.desktop[key]) {
        issues.push({ sceneId: scene.id, message: `mobile budget "${key}" exceeds desktop budget` });
      }
    }

    if (scene.camera.near >= scene.camera.far) {
      issues.push({ sceneId: scene.id, message: 'camera near plane must be smaller than far plane' });
    }

    for (const viewpoint of scene.viewpoints) {
      if (!entryIds.includes(viewpoint.entryPointId)) {
        issues.push({
          sceneId: scene.id,
          message: `viewpoint targets missing entry point "${viewpoint.entryPointId}"`,
        });
      }
    }

    for (const entry of scene.entryPoints) {
      const [x, y, z] = entry.position;
      const onFloor = scene.walkAreas.some((area) => {
        const p = closestPointInArea(area, x, z);
        return Math.hypot(p.x - x, p.z - z) < 0.01 && Math.abs(p.y - y) < 0.05;
      });
      if (!onFloor) {
        issues.push({
          sceneId: scene.id,
          message: `entry point "${entry.id}" does not stand on a walk area of the scene`,
        });
      }
    }
  }

  return issues;
}

export interface RoomIssue {
  /** Room or tour stop. */
  id: string;
  message: string;
}

/** Checks that rooms and tour stops only refer to things that exist in the scene registry. */
export function validateRooms(
  registry: readonly SceneDefinition[],
  rooms: readonly Room[],
  tour: readonly TourStop[],
): RoomIssue[] {
  const issues: RoomIssue[] = [];
  const report = (id: string, message: string) => issues.push({ id, message });
  const schemaIssues = (
    id: string,
    result: { error?: { issues: { path: PropertyKey[]; message: string }[] } | undefined },
  ) =>
    result.error?.issues.forEach((issue) =>
      report(id, `${issue.path.map(String).join('.')}: ${issue.message}`),
    );

  const roomIds: readonly string[] = rooms.map((room) => room.id);
  roomIds.filter((id, i) => roomIds.indexOf(id) !== i).forEach((id) => report(id, 'duplicate room id'));

  for (const room of rooms) {
    schemaIssues(room.id, RoomSchema.safeParse(room));
    const scene = registry.find((candidate) => candidate.id === room.sceneId);
    if (!scene) {
      report(room.id, `unknown scene "${room.sceneId}"`);
      continue;
    }
    if (!scene.entryPoints.some((e) => e.id === room.entryPointId)) {
      report(room.id, `missing entry point "${room.entryPointId}"`);
    }
    if (room.exitId && !scene.exits.some((e) => e.id === room.exitId)) {
      report(room.id, `missing exit "${room.exitId}"`);
    }
    for (const objectId of room.interactionPoints) {
      if (!scene.interactiveObjects.some((o) => o.id === objectId && o.interaction)) {
        report(room.id, `interaction point "${objectId}" is not a usable object of scene "${scene.id}"`);
      }
    }
  }

  for (const scene of registry) {
    for (const { id, interaction } of scene.interactiveObjects) {
      if (!interaction) continue;
      if (interaction.type === 'room' && !roomIds.includes(interaction.roomId)) {
        report(id, `object shows unknown room "${interaction.roomId}"`);
      }
      const owners = rooms.filter((r) => r.sceneId === scene.id && r.interactionPoints.includes(id));
      if (owners.length !== 1) report(id, `object belongs to ${owners.length} rooms, expected 1`);
    }
  }

  for (const stop of tour) {
    schemaIssues(stop.roomId, TourStopSchema.safeParse(stop));
    const room = rooms.find((candidate) => candidate.id === stop.roomId);
    const scene = registry.find((candidate) => candidate.id === room?.sceneId);
    if (!scene) {
      report(stop.roomId, `tour stop in unknown room "${stop.roomId}"`);
      continue;
    }
    if (!scene.entryPoints.some((e) => e.id === stop.entryPointId)) {
      report(stop.roomId, `tour stop looks from missing entry point "${stop.entryPointId}"`);
    }
    for (const { pointAt } of stop.parts) {
      if (pointAt && !scene.interactiveObjects.some((o) => o.id === pointAt && o.interaction)) {
        report(stop.roomId, `tour stop points at missing object "${pointAt}"`);
      }
    }
  }
  const stops = tour.map((stop) => stop.roomId);
  stops.filter((id, i) => stops.indexOf(id) !== i).forEach((id) => report(id, 'explained twice in the tour'));
  return issues;
}
