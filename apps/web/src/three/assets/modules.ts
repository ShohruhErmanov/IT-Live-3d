import type { AcademyModule } from '@itla/scene-config';
import manifest from '../../../../../blender/exports/web/manifest.json';
import receptionist from '../../../../../blender/exports/web/receptionist.json';
import type { QualityTier } from '../../state/experience-store';

const configuredBase = import.meta.env.VITE_ASSET_BASE_URL as string | undefined;

/** Object storage / CDN when configured, otherwise the files that vite-academy-assets.ts serves with the app. */
const ASSET_BASE = (configuredBase || `${import.meta.env.BASE_URL}academy-assets`).replace(/\/$/, '');

/** The version is part of the address, so every file can be cached for good. */
const base = (tier: QualityTier) => `${ASSET_BASE}/${manifest.version}/${tier}`;

export function moduleUrl(id: AcademyModule, tier: QualityTier): string {
  return `${base(tier)}/${id}.glb`;
}

export function lightmapUrl(id: AcademyModule, tier: QualityTier): string {
  return `${base(tier)}/${id}.lightmap.webp`;
}

/** Sizes of all files a module needs, by file name; textures are shared between modules. */
export function moduleFiles(id: AcademyModule, tier: QualityTier): Record<string, number> {
  const { modules, textures } = manifest.tiers[tier];
  const { bytes, lightmapBytes, textures: names } = modules[id];
  return {
    [`${id}.glb`]: bytes,
    [`${id}.lightmap.webp`]: lightmapBytes,
    ...Object.fromEntries(
      names.map((name) => [`${name}.webp`, textures[`${name}.webp` as keyof typeof textures]]),
    ),
  };
}

/** The receptionist's model. It changes independently of the building, so it has a version of its own. */
export function characterUrl(tier: QualityTier): string {
  return `${base(tier)}/receptionist.glb?v=${receptionist.version}`;
}
