/// <reference types="node" />
import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Prisma 7 configuration: the connection URL lives here (not in schema.prisma) and comes from the environment.
// The repository-level .env (if present) is loaded with Node's built-in loader — no extra dependency.
const rootEnv = new URL('../../.env', import.meta.url);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // A placeholder is used only so that offline commands (`prisma validate`, `prisma format`) work without a
    // database. Commands that connect (migrate, db push) fail loudly with this value instead of using a real DB.
    url: process.env.DATABASE_URL ?? 'postgresql://unset:unset@127.0.0.1:1/unset',
  },
});
