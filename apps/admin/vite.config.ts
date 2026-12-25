import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, defaultClientConditions } from 'vite';

// `.env` in the root says NODE_ENV=development for the API. Vite would follow it and put the slow development version of
// React into the built site; an empty value makes it keep its own choice (development for `dev`, production for `build`).
process.env.VITE_USER_NODE_ENV = '';

export default defineConfig({
  envDir: '../..',
  plugins: [react(), tailwindcss()],
  resolve: {
    conditions: ['source', ...defaultClientConditions],
  },
  server: {
    port: Number(process.env.ADMIN_PORT ?? 5181),
    strictPort: true,
  },
  build: { target: 'es2022', sourcemap: true },
});
