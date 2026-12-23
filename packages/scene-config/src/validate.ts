import { SCENE_IDS } from '@itla/shared-types';
import { SceneDefinitionSchema, type QualityBudget, type SceneDefinition } from './schema.js';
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
