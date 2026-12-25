import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACADEMY_MODULES, SCENE_REGISTRY } from '@itla/scene-config';
import manifest from '../../../../../blender/exports/web/manifest.json';
import { lightmapUrl, moduleFiles, moduleUrl } from './modules';

const exports = new URL('../../../../../blender/exports/', import.meta.url);
const TIERS = ['desktop', 'mobile'] as const;

describe('web assets', () => {
  it('were made from the current Blender exports (otherwise run pnpm academy:web)', () => {
    for (const [name, hash] of Object.entries(manifest.sources)) {
      const source = readFileSync(new URL(`rooms/${name}`, exports));
      expect(createHash('sha256').update(source).digest('hex'), name).toBe(hash);
    }
    // Every module and its light, and the list of the doors.
    expect(Object.keys(manifest.sources)).toHaveLength(ACADEMY_MODULES.length * 2 + 1);
  });

  it.each(TIERS)('all files of the %s set exist with the size in the manifest', (tier) => {
    for (const id of ACADEMY_MODULES) {
      for (const [name, bytes] of Object.entries(moduleFiles(id, tier))) {
        const folder = name.startsWith('T_') ? 'textures/' : '';
        const file = new URL(`web/${tier}/${folder}${name}`, exports);
        expect(existsSync(file), name).toBe(true);
        expect(statSync(file).size, name).toBe(bytes);
      }
      expect(moduleUrl(id, tier)).toContain(`${manifest.version}/${tier}/${id}.glb`);
      expect(lightmapUrl(id, tier)).toContain(`${id}.lightmap.webp`);
    }
  });

  it('lost nothing against the exports', () => {
    for (const id of ACADEMY_MODULES) {
      const glb = readFileSync(new URL(`rooms/${id}.glb`, exports));
      const gltf = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))) as {
        meshes: { primitives: { indices: number }[] }[];
        accessors: { count: number }[];
      };
      const triangles = gltf.meshes
        .flatMap((mesh) => mesh.primitives)
        .reduce((sum, primitive) => sum + gltf.accessors[primitive.indices]!.count / 3, 0);
      expect(manifest.tiers.desktop.modules[id].triangles, id).toBe(triangles);
      // Phones get simpler furniture, but the same rooms.
      const { triangles: simplified } = manifest.tiers.mobile.modules[id];
      expect(simplified, id).toBeLessThanOrEqual(triangles);
      expect(simplified, id).toBeGreaterThan(triangles * 0.35);
    }
  });

  it.each(TIERS)('every scene stays within its %s budget for triangles and download', (tier) => {
    for (const scene of SCENE_REGISTRY) {
      const files = Object.assign({}, ...scene.modules.map((id) => moduleFiles(id, tier))) as Record<
        string,
        number
      >;
      const megabytes = Object.values(files).reduce((a, b) => a + b, 0) / 1e6;
      const triangles = scene.modules.reduce((s, id) => s + manifest.tiers[tier].modules[id].triangles, 0);
      expect(megabytes, scene.id).toBeLessThan(scene.budgets[tier].transferSizeMB);
      expect(triangles, scene.id).toBeLessThan(scene.budgets[tier].triangles);
    }
  });
});
