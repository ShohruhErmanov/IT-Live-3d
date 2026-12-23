import type { AcademyModule } from '@itla/scene-config';

const configuredBase = import.meta.env.VITE_ASSET_BASE_URL as string | undefined;

/** Object storage / CDN when configured, otherwise the files that vite-academy-assets.ts serves with the app. */
const ASSET_BASE = (configuredBase || `${import.meta.env.BASE_URL}academy-assets`).replace(/\/$/, '');

export function moduleUrl(id: AcademyModule): string {
  return `${ASSET_BASE}/rooms/${id}.glb`;
}

export function lightmapUrl(id: AcademyModule): string {
  return `${ASSET_BASE}/rooms/${id}.lightmap.webp`;
}
