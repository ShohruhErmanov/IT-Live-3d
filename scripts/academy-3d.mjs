#!/usr/bin/env node
/**
 * Runs the academy reconstruction pipeline in headless Blender.
 * Usage: pnpm academy:3d <step ...>   steps: textures | build | bake | export | validate | render | match
 * Default (no step): build bake export validate. Blender is found via BLENDER_PATH, then the usual install paths.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const blenderDir = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'blender');
const script = (name) => join(blenderDir, 'scripts', name);
const master = join(blenderDir, 'academy', 'academy_master.blend');
const exportsDir = join(blenderDir, 'exports');
const textures = join(blenderDir, 'textures');

const blender =
  [
    process.env.BLENDER_PATH,
    'C:\\Program Files\\Blender Foundation\\Blender 4.5\\blender.exe',
    '/Applications/Blender.app/Contents/MacOS/Blender',
  ].find((candidate) => candidate && existsSync(candidate)) ?? 'blender';

const fresh = (name, ...args) => ['--factory-startup', '--python', script(name), '--', ...args];
const onMaster = (name, ...args) => [master, '--python', script(name), '--', ...args];
const steps = {
  textures: [fresh('make_textures.py', textures), fresh('make_branding.py', join(textures, 'branding'))],
  build: [fresh('build_academy.py', master)],
  bake: [onMaster('bake_lightmaps.py', exportsDir)],
  export: [onMaster('export_glb.py', exportsDir)],
  validate: [
    fresh(
      'validate_scene.py',
      master,
      exportsDir,
      join(exportsDir, '_diagnostics', 'academy-validation.json'),
    ),
  ],
  render: [onMaster('render_academy.py', join(blenderDir, 'renders'))],
  match: [onMaster('render_academy.py', join(blenderDir, 'renders'), '--match', '--samples', '64')],
};

const requested = process.argv.slice(2).filter((arg) => arg !== '--');
const plan = requested.length > 0 ? requested : ['build', 'bake', 'export', 'validate'];
const unknown = plan.filter((step) => !(step in steps));
if (unknown.length > 0) {
  console.error(`Unknown step: ${unknown.join(', ')}. Available: ${Object.keys(steps).join(', ')}`);
  process.exit(1);
}

for (const step of plan) {
  for (const args of steps[step]) {
    console.log(`\n== ${step}: ${args.find((arg) => arg.endsWith('.py'))}`);
    const run = spawnSync(blender, ['--background', '--python-exit-code', '2', ...args], {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    });
    if (run.error) {
      console.error(`Failed to start Blender: ${run.error.message}. Set BLENDER_PATH.`);
      process.exit(1);
    }
    const lines = `${run.stdout}\n${run.stderr}`.split(/\r?\n/);
    const keep =
      /^(BUILD|BAKED|EXPORTED|RENDERED|device|VALIDATION|\[(PASS|FAIL)\]|Traceback|\s+File |\w*Error)/;
    console.log(lines.filter((line) => keep.test(line)).join('\n'));
    if (run.status !== 0) {
      console.error(`${step} failed with exit code ${run.status}`);
      process.exit(1);
    }
  }
}
