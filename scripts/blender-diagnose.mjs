#!/usr/bin/env node
/**
 * Runs the headless Blender pipeline diagnostic and prints a summary.
 * Blender is located via BLENDER_PATH, then the default Windows install path, then `blender` on PATH.
 * Usage: pnpm blender:diagnose
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = join(root, 'blender', 'exports', '_diagnostics');
const script = join(root, 'blender', 'scripts', 'diagnostics', 'blender_diagnostic.py');

function locateBlender() {
  const candidates = [
    process.env.BLENDER_PATH,
    'C:\\Program Files\\Blender Foundation\\Blender 4.5\\blender.exe',
    '/Applications/Blender.app/Contents/MacOS/Blender',
  ].filter(Boolean);
  for (const candidate of candidates) if (existsSync(candidate)) return candidate;
  return 'blender';
}

const blender = locateBlender();
console.log(`Using Blender: ${blender}`);

const result = spawnSync(
  blender,
  [
    '--background',
    '--factory-startup',
    '--python-exit-code',
    '2',
    '--python',
    script,
    '--',
    '--output-dir',
    outputDir,
  ],
  { encoding: 'utf8', timeout: 300_000 },
);

if (result.error) {
  console.error(`Failed to start Blender: ${result.error.message}`);
  console.error('Set BLENDER_PATH in .env or your shell to the blender executable.');
  process.exit(1);
}

const lines = `${result.stdout}\n${result.stderr}`
  .split(/\r?\n/)
  .filter((l) => /^\[(PASS|FAIL)\]|DIAGNOSTIC RESULT|Report written|Error|Traceback/.test(l));
console.log(lines.join('\n'));

const reportPath = join(outputDir, 'diagnostic-report.json');
if (!existsSync(reportPath)) {
  console.error(`No report produced (exit code ${result.status}).`);
  process.exit(1);
}
const report = JSON.parse(readFileSync(reportPath, 'utf8'));
console.log(
  `\nBlender ${report.info.blender_version} | Python ${report.info.python_version} | glTF add-on ${report.info.gltf_addon_version}`,
);
process.exit(report.passed && result.status === 0 ? 0 : 1);
