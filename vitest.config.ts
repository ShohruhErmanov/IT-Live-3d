import { defineConfig } from 'vitest/config';

// One root runner for all workspaces. Workspace packages resolve from TypeScript source via the "source" condition.
export default defineConfig({
  resolve: {
    conditions: ['source'],
  },
  test: {
    include: ['packages/*/src/**/*.test.ts', 'apps/*/src/**/*.test.{ts,tsx}'],
    environment: 'node',
    passWithNoTests: false,
  },
});
