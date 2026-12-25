import { defineConfig } from 'vitest/config';

// One root runner for all workspaces. Workspace packages resolve from TypeScript source via the "source" condition.
export default defineConfig({
  resolve: {
    conditions: ['source'],
  },
  // Tests run through Vite's server environment, which has its own condition list; without it the built `dist` is used.
  ssr: {
    resolve: { conditions: ['source'] },
  },
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.{ts,tsx}'],
    environment: 'node',
    passWithNoTests: false,
    // Some tests compute the whole building or every frame of the tour; on a busy computer five seconds are too few.
    testTimeout: 30_000,
  },
});
