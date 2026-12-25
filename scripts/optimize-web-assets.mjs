#!/usr/bin/env node
/**
 * Makes the files the web app downloads from the Blender exports. The exports themselves stay untouched.
 * Usage: pnpm academy:web        reads blender/exports/rooms, writes blender/exports/web
 *
 *   web/<tier>/<module>.glb             joined by material, Meshopt compressed, textures referenced by name
 *   web/<tier>/<module>.lightmap.webp   baked light
 *   web/<tier>/textures/*.webp          each surface texture once, shared by all modules
 *   web/manifest.json                   sizes for the progress bar, source hashes for the freshness test
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, Verbosity, Logger } from '@gltf-transform/core';
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
  EXTTextureWebP,
  KHRMeshQuantization,
} from '@gltf-transform/extensions';
import {
  compactPrimitive,
  dedup,
  flatten,
  join as joinMeshes,
  prune,
  quantize,
  reorder,
  simplifyPrimitive,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'blender', 'exports', 'rooms');
const target = join(root, 'blender', 'exports', 'web');

const MODULES = [
  'exterior',
  'stairs',
  'hall',
  'study-room',
  'kitchen',
  'rooms-south',
  'rooms-east',
  'rooms-north',
  'back-rooms',
];
/** `simplify`: share of the triangles of round and soft things (cushions, tubes, leaves) that phones get. */
const TIERS = {
  desktop: { textureScale: 1, lightmapScale: 1, simplify: null },
  mobile: { textureScale: 0.5, lightmapScale: 0.5, simplify: { ratio: 0.4, error: 0.0006 } },
};
const SOFT = /Leather|Fabric|Tube|Chrome|Leaf|Plastic|Curtain|BlackSteel|Water|Column/;

/**
 * Door leaves that people walk through. The exports contain them closed and joined with the walls; here their
 * triangles move into nodes of their own, so that the app can turn them around the hinge. Shape and light stay as they are.
 * `box` (glTF metres) encloses the leaf with its fittings but no other surface completely, `middle` is the middle of the doorway
 * in plan. The leaves of the upper floor come from Blender (create_architecture.py, door_leaf).
 */
const DOOR_LEAVES = [
  {
    id: 'main-entrance',
    node: 'DOOR_MainEntrance_Left',
    module: 'exterior',
    box: { min: [-2.862, 0, 7.78], max: [-2.029, 2.165, 7.96] },
    hinge: [-2.86, 7.87],
    middle: [-2.03, 7.87],
    openDeg: -90,
  },
  {
    id: 'main-entrance',
    node: 'DOOR_MainEntrance_Right',
    module: 'exterior',
    box: { min: [-2.031, 0, 7.78], max: [-1.199, 2.165, 7.96] },
    hinge: [-1.2, 7.87],
    middle: [-2.03, 7.87],
    openDeg: 90,
  },
  ...JSON.parse(await readFile(join(root, 'blender', 'exports', 'doors.json'), 'utf8')),
];

/** Moves the triangles inside the box into a new node. */
function separateDoorLeaf(document, { id, node: name, box, hinge, middle, openDeg }) {
  const mesh = document.createMesh(name);
  for (const node of document.getRoot().listNodes()) {
    if (!node.getMesh() || node.getName().startsWith('DOOR_')) continue;
    for (const primitive of node.getMesh().listPrimitives()) {
      const position = primitive.getAttribute('POSITION');
      const index = primitive.getIndices();
      const inside = Array.from({ length: position.getCount() }, (_, i) =>
        position.getElement(i, []).every((v, k) => v >= box.min[k] - 1e-4 && v <= box.max[k] + 1e-4),
      );
      const leaf = [];
      const rest = [];
      for (let i = 0; i < index.getCount(); i += 3) {
        const triangle = [index.getScalar(i), index.getScalar(i + 1), index.getScalar(i + 2)];
        (triangle.every((vertex) => inside[vertex]) ? leaf : rest).push(...triangle);
      }
      if (leaf.length === 0) continue;
      const indices = (values) => index.clone().setArray(new Uint32Array(values));
      mesh.addPrimitive(compactPrimitive(primitive.clone().setIndices(indices(leaf))));
      if (rest.length === 0) primitive.dispose();
      else compactPrimitive(primitive.setIndices(indices(rest)));
    }
  }
  if (mesh.listPrimitives().length === 0) throw new Error(`${name}: no geometry inside the box`);
  const node = document
    .createNode(name)
    .setMesh(mesh)
    .setExtras({ itla_door: id, itla_hinge: hinge, itla_middle: middle, itla_open_deg: openDeg });
  document.getRoot().listScenes()[0].addChild(node);
}

function simplifySoftParts(document, options) {
  for (const primitive of document
    .getRoot()
    .listMeshes()
    .flatMap((mesh) => mesh.listPrimitives())) {
    if (!SOFT.test(primitive.getMaterial()?.getName() ?? '')) continue;
    simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ...options });
    compactPrimitive(primitive);
  }
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'meshopt.encoder': MeshoptEncoder,
});

/** GLB container around a JSON document whose images stay external files. */
function packGlb(json, binary) {
  const pad = (buffer, fill) => Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4, fill)]);
  const text = pad(Buffer.from(JSON.stringify(json)), 0x20);
  const bin = pad(Buffer.from(binary), 0);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + text.length + bin.length, 8);
  header.writeUInt32LE(text.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bin.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, text, binHeader, bin]);
}

async function textureToWebp(name, bytes, scale) {
  const image = sharp(bytes);
  const { width, height, hasAlpha } = await image.metadata();
  const resized =
    scale === 1
      ? image
      : image.resize(Math.max(256, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), {
          fit: 'fill',
        });
  // Signs carry small lettering, normal maps show block artefacts as dents: both get a higher quality.
  const quality = hasAlpha || /Sign|Brand|Banner|Values|Hours|Pylon|WCDoor|Normal/.test(name) ? 92 : 84;
  return resized.webp({ quality, alphaQuality: 100, effort: 5 }).toBuffer();
}

async function buildModule(id, tier) {
  const { textureScale, lightmapScale, simplify } = TIERS[tier];
  const document = await io.read(join(source, `${id}.glb`));
  document.setLogger(new Logger(Verbosity.ERROR));
  document.createExtension(EXTTextureWebP).setRequired(true);

  // The lightmap intensity is the same for the whole module; joining meshes drops node extras, so it moves to the scene.
  const scales = new Set(
    document
      .getRoot()
      .listNodes()
      .map((node) => node.getExtras().itla_light_scale)
      .filter((scale) => scale !== undefined),
  );
  if (scales.size !== 1) throw new Error(`${id}: expected one lightmap scale, found ${scales.size}`);
  document
    .getRoot()
    .listScenes()[0]
    .setExtras({ itla_light_scale: [...scales][0], itla_module: id });

  const doors = DOOR_LEAVES.filter((door) => door.module === id);
  for (const door of doors) separateDoorLeaf(document, door);

  await document.transform(
    dedup(),
    flatten(),
    joinMeshes({ filter: (node) => !node.getName().startsWith('DOOR_') }),
    weld(),
    (doc) => simplify && simplifySoftParts(doc, simplify),
    prune({ keepLeaves: true, keepAttributes: true, keepExtras: true }),
    reorder({ encoder: MeshoptEncoder, target: 'size' }),
    // The street module is 120 m long: 16 bits would move facade signs by up to 2 mm, so it keeps exact positions.
    quantize({
      pattern: id === 'exterior' ? /^(NORMAL|TEXCOORD)/ : /^(POSITION|NORMAL|TEXCOORD)/,
      quantizePosition: 16,
      quantizeNormal: 10,
      quantizeTexcoord: 16,
    }),
  );
  // quantize() only declares this when positions are quantized; the exterior keeps float positions.
  document.createExtension(KHRMeshQuantization).setRequired(true);
  document
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });

  for (const texture of document.getRoot().listTextures()) {
    const name = texture.getName();
    if (!/^T_[A-Za-z0-9_]+$/.test(name)) throw new Error(`${id}: unexpected texture name "${name}"`);
    const file = join(target, tier, 'textures', `${name}.webp`);
    const webp = await textureToWebp(name, texture.getImage(), textureScale);
    const known = written.get(file);
    if (known && !known.equals(webp)) throw new Error(`${name} differs between modules`);
    if (!known) await writeFile(file, webp);
    written.set(file, webp);
    texture.setImage(webp).setMimeType('image/webp').setURI(`textures/${name}.webp`);
  }

  const { json, resources } = await io.writeJSON(document, { basename: id });
  const binName = json.buffers.find((buffer) => buffer.uri?.endsWith('.bin'))?.uri;
  if (!binName) throw new Error(`${id}: no binary buffer`);
  for (const buffer of json.buffers) if (buffer.uri === binName) delete buffer.uri;
  const glb = packGlb(json, resources[binName]);
  await writeFile(join(target, tier, `${id}.glb`), glb);

  const lightmapFile = join(source, `${id}.lightmap.webp`);
  const lightmap = join(target, tier, `${id}.lightmap.webp`);
  const baked = await readFile(lightmapFile);
  if (lightmapScale === 1) await writeFile(lightmap, baked);
  else {
    const { width, height } = await sharp(baked).metadata();
    await sharp(baked)
      .resize(width * lightmapScale, height * lightmapScale)
      .webp({ quality: 92, effort: 5 })
      .toFile(lightmap);
  }

  const primitives = json.nodes
    .filter((node) => node.mesh !== undefined)
    .flatMap((node) => json.meshes[node.mesh].primitives);
  return {
    bytes: glb.length,
    lightmapBytes: (await stat(lightmap)).size,
    triangles: primitives.reduce((sum, p) => sum + json.accessors[p.indices].count / 3, 0),
    drawCalls: primitives.length,
    doors: doors.map((door) => door.node),
    textures: document
      .getRoot()
      .listTextures()
      .map((texture) => texture.getName())
      .sort(),
  };
}

const sha256 = async (file) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex');

const written = new Map();
const script = await readFile(fileURLToPath(import.meta.url));
const manifest = { version: '', sources: {}, tiers: {} };
manifest.sources['../doors.json'] = await sha256(join(source, '..', 'doors.json'));
for (const id of MODULES) {
  for (const name of [`${id}.glb`, `${id}.lightmap.webp`]) {
    manifest.sources[name] = await sha256(join(source, name));
  }
}
for (const tier of Object.keys(TIERS)) {
  await mkdir(join(target, tier, 'textures'), { recursive: true });
  const modules = {};
  for (const id of MODULES) modules[id] = await buildModule(id, tier);
  const textures = {};
  for (const [file, webp] of written) {
    if (file.startsWith(join(target, tier))) textures[file.split(/[\\/]/).pop()] = webp.length;
  }
  manifest.tiers[tier] = { modules, textures };

  const sum = (values) => Object.values(values).reduce((a, b) => a + b, 0);
  const total = sum(textures) + Object.values(modules).reduce((a, m) => a + m.bytes + m.lightmapBytes, 0);
  for (const [id, m] of Object.entries(modules)) {
    console.log(
      `${tier.padEnd(8)}${id.padEnd(12)}${(m.bytes / 1e6).toFixed(2)} MB  ${m.triangles} triangles  ${m.drawCalls} draw calls`,
    );
  }
  console.log(`${tier.padEnd(8)}all files, textures counted once: ${(total / 1e6).toFixed(2)} MB\n`);
}
// Part of every URL, so that files can be cached for good.
manifest.version = createHash('sha256')
  .update(JSON.stringify(manifest))
  .update(script)
  .digest('hex')
  .slice(0, 12);
await writeFile(join(target, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

// Files are replaced in place, because a running dev server reads them; only what is no longer needed goes away.
// The receptionist comes from scripts/optimize-character.mjs.
const current = new Set([
  'manifest.json',
  'receptionist.json',
  'desktop/receptionist.glb',
  'mobile/receptionist.glb',
]);
for (const [tier, { modules, textures }] of Object.entries(manifest.tiers)) {
  for (const id of Object.keys(modules)) current.add(`${tier}/${id}.glb`).add(`${tier}/${id}.lightmap.webp`);
  for (const name of Object.keys(textures)) current.add(`${tier}/textures/${name}`);
}
for (const entry of await readdir(target, { recursive: true, withFileTypes: true })) {
  const file = join(entry.parentPath, entry.name);
  if (entry.isFile() && !current.has(relative(target, file).replaceAll('\\', '/'))) await rm(file);
}

// Picture of the landing page: a render of the same model, whole for wide screens and cut to the entrance for phones.
const hero = join(root, 'blender', 'renders', 'exterior', 'exterior_perspective.jpg');
const landing = join(root, 'apps', 'web', 'src', 'features', 'landing');
await sharp(hero).webp({ quality: 78 }).toFile(join(landing, 'academy-wide.webp'));
await sharp(hero)
  .extract({ left: 660, top: 0, width: 608, height: 1080 })
  .webp({ quality: 78 })
  .toFile(join(landing, 'academy-portrait.webp'));
