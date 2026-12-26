/**
 * Brings the database up to date. The free plan wakes the container up many times a day on a tenth of a processor, where
 * the Prisma command alone takes long, so it only runs when a migration is really missing.
 * Without a database the API starts all the same: the building can be visited, only the receptionist is not available.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';

// `pg` belongs to the database adapter of Prisma.
const { Client } = createRequire(createRequire(import.meta.url).resolve('@prisma/adapter-pg'))('pg');
const ATTEMPTS = 6;

/** Names of the finished migrations; null = the database does not answer. */
async function finished() {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const client = new Client({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 5000,
    });
    try {
      await client.connect();
      const { rows } = await client.query(
        'SELECT migration_name AS name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
      );
      return new Set(rows.map(({ name }) => name));
    } catch (error) {
      // undefined_table: a new, empty database.
      if (error.code === '42P01') return new Set();
      console.error(`Database, attempt ${attempt} of ${ATTEMPTS}: ${error.code ?? error.name}`);
      if (attempt < ATTEMPTS) await sleep(3000);
    } finally {
      await client.end().catch(() => undefined);
    }
  }
  return null;
}

const done = process.env.DATABASE_URL ? await finished() : null;
if (!done) {
  console.error('No database: the site starts without the receptionist');
} else {
  const missing = readdirSync('prisma/migrations', { withFileTypes: true }).filter(
    (entry) => entry.isDirectory() && !done.has(entry.name),
  );
  console.log(`Migrations: ${missing.length} to run`);
  if (missing.length > 0) {
    const command = ['node_modules/prisma/build/index.js', 'migrate', 'deploy'];
    const { status, signal, error } = spawnSync(process.execPath, command, { stdio: 'inherit' });
    if (status !== 0) console.error(`Migration failed: ${error?.message ?? signal ?? `exit ${status}`}`);
    process.exitCode = status ?? 1;
  }
}
