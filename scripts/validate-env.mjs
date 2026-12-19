#!/usr/bin/env node
/**
 * Environment template validation.
 * - .env.example parses, keys are unique and UPPER_SNAKE_CASE
 * - browser-exposed variables (VITE_*) never look like secrets
 * - secret-like variables in the template hold placeholders only (no real-looking keys)
 * - if a local .env exists, it defines every key of the template (values are never printed)
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];

function parse(path) {
  const entries = new Map();
  readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .forEach((line, i) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) {
        problems.push(`${path}:${i + 1} is not KEY=VALUE`);
        return;
      }
      const key = trimmed.slice(0, eq);
      if (entries.has(key)) problems.push(`${path}:${i + 1} duplicate key ${key}`);
      entries.set(key, trimmed.slice(eq + 1));
    });
  return entries;
}

const template = parse(join(root, '.env.example'));
const SECRET_NAME = /(SECRET|PASSWORD|API_KEY|ACCESS_KEY|TOKEN|PRIVATE)/;
const PLACEHOLDER = /^(|replace-me|replace-with-[\w-]+|change-me[\w-]*)$/;
const REAL_LOOKING =
  /(sk-[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|-----BEGIN)/;

for (const [key, value] of template) {
  if (!/^[A-Z][A-Z0-9_]*$/.test(key)) problems.push(`.env.example: key "${key}" is not UPPER_SNAKE_CASE`);
  if (key.startsWith('VITE_') && SECRET_NAME.test(key)) {
    problems.push(`.env.example: ${key} is exposed to the browser but looks like a secret`);
  }
  if (SECRET_NAME.test(key) && !PLACEHOLDER.test(value)) {
    problems.push(`.env.example: ${key} must contain a placeholder, not a value`);
  }
  if (REAL_LOOKING.test(value))
    problems.push(`.env.example: ${key} contains a value that looks like a real credential`);
}

const databaseUrl = template.get('DATABASE_URL') ?? '';
if (!databaseUrl.includes(`:${template.get('POSTGRES_PORT')}/`)) {
  problems.push('.env.example: DATABASE_URL port must match POSTGRES_PORT');
}

const localEnvPath = join(root, '.env');
let localNote = 'no local .env (fine for CI; copy .env.example to create one)';
if (existsSync(localEnvPath)) {
  const local = parse(localEnvPath);
  const missing = [...template.keys()].filter((k) => !local.has(k));
  if (missing.length > 0) problems.push(`.env is missing keys: ${missing.join(', ')}`);
  localNote = `local .env defines ${local.size} keys`;
}

if (problems.length > 0) {
  console.error('Environment validation FAILED:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log(`Environment validation passed: ${template.size} template keys; ${localNote}.`);
