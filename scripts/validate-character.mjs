// Checks a receptionist model against the contract in packages/scene-config/src/character.ts.
// Usage: node scripts/validate-character.mjs <file.glb> [desktop|mobile]
import { readFileSync } from 'node:fs';
import {
  BLINK_MORPHS,
  CHARACTER_LIMITS,
  CLIP_FALLBACK,
  HEAD_BONE,
  MOUTH_MORPHS,
  REQUIRED_CLIP,
  characterClipName,
} from '../packages/scene-config/dist/index.js';

const [, , file, tier = 'desktop'] = process.argv;
if (!file || !(tier in CHARACTER_LIMITS.maxTriangles)) {
  console.error('Usage: node scripts/validate-character.mjs <file.glb> [desktop|mobile]');
  process.exit(2);
}

function readGltf(path) {
  const data = readFileSync(path);
  if (
    data.length < 20 ||
    data.toString('latin1', 0, 4) !== 'glTF' ||
    data.toString('latin1', 16, 20) !== 'JSON'
  ) {
    console.error(`FAIL  ${path} is not a binary glTF file`);
    process.exit(1);
  }
  return JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)));
}

const gltf = readGltf(file);
const errors = [];
const notes = [];
const accessors = gltf.accessors ?? [];
const nodes = gltf.nodes ?? [];
const meshes = gltf.meshes ?? [];
const primitives = meshes.flatMap((mesh) => mesh.primitives);
const limit = (what, value, max) => {
  if (value > max) errors.push(`${what}: ${value}, at most ${max} allowed`);
};

const clips = new Set((gltf.animations ?? []).map((animation) => animation.name));
if (!clips.has(characterClipName(REQUIRED_CLIP)))
  errors.push(`clip ${characterClipName(REQUIRED_CLIP)} is missing`);
for (const [id, fallback] of Object.entries(CLIP_FALLBACK)) {
  if (id !== REQUIRED_CLIP && !clips.has(characterClipName(id))) {
    notes.push(`no clip ${characterClipName(id)}: "${fallback}" is played instead`);
  }
}

const bones = new Set((gltf.skins ?? []).flatMap((skin) => skin.joints));
if (bones.size === 0) errors.push('the model has no skeleton');
limit('bones', bones.size, CHARACTER_LIMITS.maxBones);
if (primitives.some((primitive) => 'WEIGHTS_1' in primitive.attributes))
  errors.push('more than 4 bones per vertex');
if (!nodes.some((node) => node.name === HEAD_BONE))
  notes.push(`no bone "${HEAD_BONE}": it does not look at visitors`);

const morphs = new Set(meshes.flatMap((mesh) => mesh.extras?.targetNames ?? []));
for (const mesh of meshes)
  limit(
    `morph targets of ${mesh.name}`,
    mesh.primitives[0].targets?.length ?? 0,
    CHARACTER_LIMITS.maxMorphTargets,
  );
if (!MOUTH_MORPHS.some((name) => morphs.has(name)))
  notes.push('no mouth shape: it speaks with gestures only');
if (!BLINK_MORPHS.every((name) => morphs.has(name))) notes.push('no eyelid shapes: it does not blink');

limit('materials', (gltf.materials ?? []).length, CHARACTER_LIMITS.maxMaterials);
const count = (primitive) => accessors[primitive.indices ?? primitive.attributes.POSITION]?.count ?? 0;
limit(
  'triangles',
  Math.round(primitives.reduce((sum, p) => sum + count(p), 0) / 3),
  CHARACTER_LIMITS.maxTriangles[tier],
);

// Quantized positions only become metres through the node, so the height can be read from plain files only.
const positions = primitives
  .map((p) => accessors[p.attributes.POSITION])
  .filter((a) => a?.componentType === 5126);
if (positions.length === primitives.length && positions.length > 0) {
  const feet = Math.min(...positions.map((a) => a.min[1]));
  const height = Math.max(...positions.map((a) => a.max[1])) - feet;
  const [low, high] = CHARACTER_LIMITS.heightM;
  if (height < low || height > high) errors.push(`height ${height.toFixed(2)} m, expected ${low}–${high} m`);
  if (Math.abs(feet) > 0.02) errors.push(`the feet are at ${feet.toFixed(2)} m, expected 0`);
} else {
  notes.push('height not checked (compressed positions): check the file before compression');
}

notes.forEach((note) => console.log(`note  ${note}`));
errors.forEach((error) => console.error(`FAIL  ${error}`));
console.log(errors.length === 0 ? `ok    ${file} (${tier})` : `${errors.length} problem(s) in ${file}`);
process.exit(errors.length === 0 ? 0 : 1);
