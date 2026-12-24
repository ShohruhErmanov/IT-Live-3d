#!/usr/bin/env node
/**
 * Repository structure & dependency-boundary validation (docs/REPOSITORY_STRUCTURE.md).
 * - required directories / files exist (including every Phase 01 document and ADR)
 * - workspace dependency rules hold (apps never depend on apps; packages never depend on apps;
 *   the allowed package graph has no cycles)
 * - source files do not import across forbidden boundaries
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];

const requiredPaths = [
  'apps/web/src/main.tsx',
  'apps/api/src/main.ts',
  'apps/api/prisma/schema.prisma',
  'apps/admin/src/main.tsx',
  'packages/shared-types/src/index.ts',
  'packages/shared-config/src/index.ts',
  'packages/ui/src/theme.css',
  'packages/scene-config/src/index.ts',
  'blender/scripts/diagnostics/blender_diagnostic.py',
  ...['academy', 'rooms', 'characters', 'materials', 'textures', 'references', 'exports', 'scripts'].map(
    (d) => `blender/${d}/README.md`,
  ),
  'infrastructure/docker/docker-compose.yml',
  '.env.example',
  '.gitignore',
  'README.md',
  'package.json',
  'pnpm-workspace.yaml',
];

const requiredDocs = [
  'README.md',
  'ARCHITECTURE_OVERVIEW.md',
  'REPOSITORY_STRUCTURE.md',
  'ENVIRONMENT_AUDIT.md',
  'TECH_STACK.md',
  'FRONTEND_ARCHITECTURE.md',
  'DESIGN_SYSTEM.md',
  'THREE_JS_ARCHITECTURE.md',
  'SCENE_MANAGEMENT.md',
  'FRONTEND_COMPONENTS.md',
  'FRONTEND_ROUTES.md',
  'FRONTEND_STATE.md',
  'BLENDER_PIPELINE.md',
  'BLENDER_SCENE_STANDARDS.md',
  'BLENDER_CHARACTER_PIPELINE.md',
  '3D_ASSET_GUIDELINES.md',
  'GLB_EXPORT_STANDARDS.md',
  'AI_ARCHITECTURE.md',
  'AI_SALESPERSON_BEHAVIOR.md',
  'AI_KNOWLEDGE_BASE.md',
  'AI_CHARACTER_INTEGRATION.md',
  'PHASE_04_AI_RECEPTIONIST_AUDIT.md',
  'PHASE_04_AI_RECEPTIONIST_ARCHITECTURE.md',
  'PHASE_04_KNOWLEDGE_BASE_SPECIFICATION.md',
  'PHASE_04_VOICE_AI_SPECIFICATION.md',
  'PHASE_04_SECURITY_AND_PRIVACY.md',
  'PHASE_04_API_CONTRACTS.md',
  'PHASE_04_COMPLETION_REPORT.md',
  'BACKEND_ARCHITECTURE.md',
  'API_CONTRACT.md',
  'DATABASE_SCHEMA.md',
  'SECURITY_ARCHITECTURE.md',
  'USER_JOURNEY.md',
  'UX_FLOWS.md',
  'COURSE_RECOMMENDATION_FLOW.md',
  'ADMIN_ARCHITECTURE.md',
  'PERFORMANCE_STRATEGY.md',
  'TESTING_STRATEGY.md',
  'DEVELOPMENT_ROADMAP.md',
  'PHASE_01_COMPLETION_REPORT.md',
].map((d) => `docs/${d}`);

const requiredAdrs = [
  '001-monorepo-strategy',
  '002-frontend-architecture',
  '003-3d-rendering-technology',
  '004-blender-production-pipeline',
  '005-glb-asset-delivery',
  '006-backend-framework',
  '007-database-selection',
  '008-ai-provider-abstraction',
  '009-voice-architecture',
  '010-character-animation-integration',
  '011-asset-storage',
  '012-performance-strategy',
  '013-conversation-transport',
  '014-staff-sessions',
].map((a) => `docs/adr/ADR-${a}.md`);

for (const p of [...requiredPaths, ...requiredDocs, ...requiredAdrs]) {
  if (!existsSync(join(root, p))) problems.push(`missing: ${p}`);
}

for (const adr of requiredAdrs.filter((p) => existsSync(join(root, p)))) {
  const text = readFileSync(join(root, adr), 'utf8');
  for (const section of [
    'Context',
    'Problem',
    'Options considered',
    'Decision',
    'Rationale',
    'Trade-offs',
    'Consequences',
  ]) {
    if (!new RegExp(`^##\\s+${section}`, 'm').test(text))
      problems.push(`${adr}: missing section "${section}"`);
  }
}

// ---- dependency rules ------------------------------------------------------
const ALLOWED_INTERNAL = {
  '@itla/shared-config': [],
  '@itla/ui': ['@itla/shared-config'], // tsconfig preset only
  '@itla/shared-types': ['@itla/shared-config'],
  '@itla/scene-config': ['@itla/shared-types', '@itla/shared-config'],
  '@itla/web': ['@itla/shared-config', '@itla/shared-types', '@itla/scene-config', '@itla/ui'],
  '@itla/admin': ['@itla/shared-config', '@itla/shared-types', '@itla/ui'],
  '@itla/api': ['@itla/shared-config', '@itla/shared-types', '@itla/scene-config'],
};

const workspaces = ['apps', 'packages'].flatMap((group) =>
  readdirSync(join(root, group))
    .map((name) => join(root, group, name))
    .filter((dir) => existsSync(join(dir, 'package.json'))),
);

const nameByDir = new Map();
for (const dir of workspaces) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  nameByDir.set(dir, pkg.name);
  const allowed = ALLOWED_INTERNAL[pkg.name];
  if (!allowed) {
    problems.push(
      `${relative(root, dir)}: workspace "${pkg.name}" has no dependency rule in validate-structure.mjs`,
    );
    continue;
  }
  const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies };
  for (const dep of Object.keys(deps).filter((d) => d.startsWith('@itla/'))) {
    if (!allowed.includes(dep)) problems.push(`${pkg.name} must not depend on ${dep}`);
  }
}

// ---- source import boundaries ---------------------------------------------
function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (['node_modules', 'dist', 'generated'].includes(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mts)$/.test(entry)) out.push(full);
  }
  return out;
}

for (const dir of workspaces) {
  const name = nameByDir.get(dir);
  const allowed = new Set([name, ...(ALLOWED_INTERNAL[name] ?? [])]);
  if (!existsSync(join(dir, 'src'))) continue;
  for (const file of walk(join(dir, 'src'))) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/from\s+['"](@itla\/[a-z-]+)/g)) {
      if (!allowed.has(match[1])) problems.push(`${relative(root, file)} imports forbidden ${match[1]}`);
    }
    for (const match of text.matchAll(/from\s+['"]((?:\.\.\/){2,}(?:apps|packages)\/[^'"]+)/g)) {
      problems.push(`${relative(root, file)} reaches into another workspace via relative path ${match[1]}`);
    }
  }
}

// ---- secrets hygiene --------------------------------------------------------
if (existsSync(join(root, '.git'))) {
  // .env must be ignored (checked textually; git itself is not required for this script)
  const gitignore = readFileSync(join(root, '.gitignore'), 'utf8');
  if (!/^\.env$/m.test(gitignore)) problems.push('.gitignore must ignore .env');
}

if (problems.length > 0) {
  console.error(`Structure validation FAILED (${problems.length} problem(s)):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(
  `Structure validation passed: ${requiredPaths.length + requiredDocs.length + requiredAdrs.length} required paths, ` +
    `${workspaces.length} workspaces, dependency boundaries OK.`,
);
