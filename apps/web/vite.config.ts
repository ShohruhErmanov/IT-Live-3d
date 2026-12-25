import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, defaultClientConditions } from 'vite';
import { academyAssets } from './vite-academy-assets';

// The "source" export condition makes Vite consume workspace packages from TypeScript source (no pre-build in dev).
// `.env` in the root says NODE_ENV=development for the API. Vite would follow it and put the slow development version of
// React into the built site; an empty value makes it keep its own choice (development for `dev`, production for `build`).
process.env.VITE_USER_NODE_ENV = '';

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
