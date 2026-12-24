import { defineConfig } from 'vitest/config';

/**
 * End-to-end tests of the built API against a real PostgreSQL (docker compose, database `itla_test`). They load `dist`,
 * because Nest needs the decorator metadata that only the TypeScript compiler writes.
 */
export default defineConfig({
  test: {
    include: ['test/**/*.e2e.test.ts'],
    globalSetup: ['test/setup-database.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
