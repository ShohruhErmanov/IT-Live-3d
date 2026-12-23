import { LinearFilter, ShaderChunk, SRGBColorSpace, type MeshStandardMaterial, type Texture } from 'three';

/** Must match UNBAKED in blender/scripts/itla_lib/web.py: these materials have no place in the lightmap. */
const UNBAKED = new Set([
  'MAT_Glass_Clear',
  'MAT_Glass_FacadeTinted',
  'MAT_Light_Emissive',
  'MAT_Leaf_Green',
  'MAT_Leaf_Moss',
  'MAT_Metal_Chrome',
  'MAT_Metal_DarkTube',
  'MAT_Sign_Gold',
  'MAT_Brass',
]);

const IBL_DIFFUSE = 'iblIrradiance += getIBLIrradiance( geometryNormal );';
const IBL_SPECULAR = 'radiance += iblRadiance;';

/**
 * The lightmap already holds all diffuse light, so the environment map only adds reflections. These are dimmed where
 * little light arrives and capped, otherwise walls would mirror the bright studio lamps of the map, which are not there.
 */
const BAKED_LIGHT_CHUNK = ShaderChunk.lights_fragment_maps
  .replace(IBL_DIFFUSE, '')
  .replace(
    IBL_SPECULAR,
    'radiance += min( iblRadiance, vec3( 0.8 ) ) * clamp( dot( lightMapIrradiance, vec3( 0.2126, 0.7152, 0.0722 ) ) * 1.2, 0.08, 1.0 );',
  );

export function isBaked(material: MeshStandardMaterial): boolean {
  return !UNBAKED.has(material.name);
}

export function prepareLightmap(texture: Texture): void {
  texture.flipY = false;
  texture.channel = 1;
  texture.colorSpace = SRGBColorSpace;
  // Mipmaps would mix neighbouring charts of the atlas.
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
}

export function applyLightmap(material: MeshStandardMaterial, texture: Texture, scale: number): void {
  material.lightMap = texture;
  // The file stores irradiance / pi (what a white surface shows); three.js expects irradiance.
  material.lightMapIntensity = scale * Math.PI;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_maps>',
      BAKED_LIGHT_CHUNK,
    );
  };
}
