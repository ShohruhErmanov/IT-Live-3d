import type { MeshStandardMaterial, Texture } from 'three';

const SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'] as const;

const shared = new Map<string, Texture>();

/**
 * Several modules use the same surface textures (floor, walls, granite). Keeps one GPU copy of each instead of one per
 * module. Texture names are unique in the export; the rest of the key covers different use of the same picture.
 */
export function shareTextures(material: MeshStandardMaterial): void {
  for (const slot of SLOTS) {
    const texture = material[slot];
    if (!texture?.name) continue;
    const key = [
      texture.name,
      texture.colorSpace,
      texture.wrapS,
      texture.wrapT,
      texture.channel,
      ...texture.repeat,
      ...texture.offset,
      texture.rotation,
    ].join('|');
    const known = shared.get(key);
    if (!known) shared.set(key, texture);
    else if (known !== texture) {
      material[slot] = known;
      texture.dispose();
    }
  }
}
