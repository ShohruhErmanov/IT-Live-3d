import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, defaultClientConditions } from 'vite';
import { academyAssets } from './vite-academy-assets';

// The "source" export condition makes Vite consume workspace packages from TypeScript source (no pre-build in dev).
export default defineConfig({
  envDir: '../..',
  plugins: [react(), tailwindcss(), academyAssets()],
  resolve: {
    conditions: ['source', ...defaultClientConditions],
  },
  server: {
    port: Number(process.env.WEB_PORT ?? 5180),
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    // No manualChunks: three.js/R3F stay in the lazily imported experience chunk. A manual vendor chunk was tried and
    // pulled shared modules (zustand) into it, forcing three.js onto the landing page — verify with `pnpm build`.
  },
});
