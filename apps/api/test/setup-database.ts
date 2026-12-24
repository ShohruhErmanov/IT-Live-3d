import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

/** The test database next to the development database; tests empty it, so the name is checked. */
export function testDatabaseUrl(): string {
  const file = resolve(root, '../../.env');
  if (!process.env.DATABASE_URL && existsSync(file)) process.loadEnvFile(file);
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is needed for the end-to-end tests');
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = '/itla_test';
  return url.toString();
}

/** `prisma migrate deploy` creates the database if it is missing and applies the real migrations. */
export default function setup(): void {
  const prisma = createRequire(resolve(root, 'package.json')).resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prisma, 'migrate', 'deploy'], {
    cwd: root,
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}
