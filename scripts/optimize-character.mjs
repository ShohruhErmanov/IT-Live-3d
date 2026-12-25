#!/usr/bin/env node
/**
 * Makes the receptionist's web files from blender/exports/characters (written by blender/scripts/build_receptionist.py).
 * Usage: pnpm academy:character, then pnpm validate:character <file> desktop|mobile
 *
 *   web/<tier>/receptionist.glb   Meshopt compressed, WebP textures inside
 *   web/receptionist.json         version for the address of the files, sizes
 */
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO, Verbosity } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  compactPrimitive,
  dedup,
  prune,
  quantize,
  reorder,
  resample,
  simplifyPrimitive,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'blender', 'exports', 'characters');
const target = join(root, 'blender', 'exports', 'web');

/** Longest side of a texture in pixels; `face` is the share of the face's triangles that stays. */
const TIERS = {
  desktop: { color: 2048, normal: 1024, hair: 1024, face: 1 },
  mobile: { color: 1024, normal: 512, hair: 1024, face: 0.52 },
};

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});

async function build(tier) {
  const limits = TIERS[tier];
  const document = await io.read(join(source, `receptionist_${tier}.glb`));
  document.setLogger(new Logger(Verbosity.WARN));
  for (const animation of document.getRoot().listAnimations()) {
    // The Meshopt filter treats the tangents of a spline as rotations and makes them one unit long: she would tremble.
    if (animation.listSamplers().some((sampler) => sampler.getInterpolation() === 'CUBICSPLINE'))
      throw new Error(`${animation.getName()} is a spline; export linear keys`);
  }
  await document.transform(dedup(), weld(), resample({ tolerance: 1e-4 }));

  if (limits.face < 1) {
    // Here and not in Blender, because Blender cannot simplify a mesh that has face shapes.
    for (const mesh of document.getRoot().listMeshes()) {
      if (mesh.getName() !== 'CH_Receptionist_Face') continue;
      for (const primitive of mesh.listPrimitives()) {
        simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: limits.face, error: 0.004 });
        compactPrimitive(primitive);
      }
    }
  }

  for (const texture of document.getRoot().listTextures()) {
    const name = texture.getName();
    const kind = /Normal/.test(name) ? 'normal' : /Hair/.test(name) ? 'hair' : 'color';
    const webp = await sharp(texture.getImage())
      .resize(limits[kind], limits[kind])
      .webp({ quality: kind === 'color' ? 86 : 90, alphaQuality: 95, effort: 6 })
      .toBuffer();
    texture.setImage(webp).setMimeType('image/webp');
  }

  await document.transform(
    prune({ keepLeaves: true, keepAttributes: false }),
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8 }),
  );
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const glb = await io.writeBinary(document);
  await writeFile(join(target, tier, 'receptionist.glb'), glb);
  return glb;
}

const [desktop, mobile] = await Promise.all([build('desktop'), build('mobile')]);
const version = createHash('sha256').update(desktop).update(mobile).digest('hex').slice(0, 12);
const manifest = { version, bytes: { desktop: desktop.length, mobile: mobile.length } };
await writeFile(join(target, 'receptionist.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`receptionist ${version}: desktop ${desktop.length} bytes, mobile ${mobile.length} bytes`);
