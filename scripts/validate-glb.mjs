#!/usr/bin/env node
/**
 * Validates GLB/glTF files with the official Khronos glTF-Validator.
 * Usage: pnpm validate:glb [file-or-directory ...]   (default: blender/exports)
 * Exit code 1 if any file has validation errors. Warnings are reported but do not fail the run.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import validator from 'gltf-validator';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const inputs = process.argv.slice(2);
const targets = inputs.length > 0 ? inputs.map((p) => resolve(p)) : [join(root, 'blender', 'exports')];

function collect(path, out = []) {
  if (!existsSync(path)) return out;
  if (statSync(path).isDirectory()) {
    for (const entry of readdirSync(path)) collect(join(path, entry), out);
  } else if (['.glb', '.gltf'].includes(extname(path).toLowerCase())) {
    out.push(path);
  }
  return out;
}

const files = targets.flatMap((t) => collect(t));
if (files.length === 0) {
  console.log('No .glb/.gltf files found.');
  process.exit(0);
}

let failed = 0;
for (const file of files) {
  const report = await validator.validateBytes(new Uint8Array(readFileSync(file)), {
    uri: file,
    maxIssues: 50,
    externalResourceFunction: (uri) =>
      Promise.resolve(new Uint8Array(readFileSync(resolve(dirname(file), decodeURIComponent(uri))))),
  });
  const { numErrors, numWarnings, numInfos } = report.issues;
  const info = report.info ?? {};
  const label = relative(root, file);
  console.log(
    `${numErrors === 0 ? 'OK  ' : 'FAIL'} ${label} — errors ${numErrors}, warnings ${numWarnings}, infos ${numInfos}` +
      ` | triangles ${info.totalTriangleCount ?? '?'}, draw calls ${info.drawCallCount ?? '?'}, materials ${info.materialCount ?? '?'}`,
  );
  for (const msg of report.issues.messages.filter((m) => m.severity <= 1)) {
    console.log(
      `     [${msg.severity === 0 ? 'error' : 'warn'}] ${msg.code} ${msg.pointer ?? ''} ${msg.message}`,
    );
  }
  if (numErrors > 0) failed += 1;
}

process.exit(failed > 0 ? 1 : 0);
