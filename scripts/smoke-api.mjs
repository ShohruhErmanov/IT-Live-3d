#!/usr/bin/env node
/**
 * API smoke test: starts the built API (apps/api/dist) on a free port, checks GET /api/v1/health against the shared
 * contract shape and the uniform 404 error envelope, then stops the process.
 * Prerequisite: pnpm --filter @itla/api build
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const entry = join(root, 'apps', 'api', 'dist', 'main.js');
if (!existsSync(entry)) {
  console.error('apps/api/dist/main.js not found — run `pnpm --filter @itla/api build` first.');
  process.exit(1);
}

const port = await new Promise((res) => {
  const srv = createServer().listen(0, '127.0.0.1', () => {
    const { port: p } = srv.address();
    srv.close(() => res(p));
  });
});

const child = spawn(process.execPath, [entry], {
  env: { ...process.env, API_PORT: String(port), API_HOST: '127.0.0.1', NODE_ENV: 'test' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
child.stdout.on('data', (d) => (output += d));
child.stderr.on('data', (d) => (output += d));

const base = `http://127.0.0.1:${port}/api/v1`;
const failures = [];

async function waitForServer() {
  for (let i = 0; i < 50; i += 1) {
    try {
      return await fetch(`${base}/health`);
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error(`API did not start.\n${output}`);
}

try {
  const health = await waitForServer();
  const body = await health.json();
  if (health.status !== 200) failures.push(`health status ${health.status}`);
  if (body.status !== 'ok' || body.service !== 'itla-api' || Number.isNaN(Date.parse(body.time))) {
    failures.push(`unexpected health body ${JSON.stringify(body)}`);
  }

  const missing = await fetch(`${base}/does-not-exist`);
  const err = await missing.json();
  if (
    missing.status !== 404 ||
    err?.error?.code !== 'NOT_FOUND' ||
    typeof err?.error?.requestId !== 'string'
  ) {
    failures.push(`unexpected 404 envelope ${missing.status} ${JSON.stringify(err)}`);
  }

  const cors = await fetch(`${base}/health`, { headers: { Origin: 'https://evil.example' } });
  if (cors.headers.get('access-control-allow-origin')) failures.push('CORS allowed an unlisted origin');
} catch (error) {
  failures.push(String(error));
} finally {
  child.kill();
}

if (failures.length > 0) {
  console.error('API smoke test FAILED:\n  - ' + failures.join('\n  - '));
  process.exit(1);
}
console.log(`API smoke test passed on port ${port}: health contract, 404 error envelope, CORS allow-list.`);
