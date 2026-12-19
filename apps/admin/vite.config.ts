import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, defaultClientConditions } from 'vite';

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
