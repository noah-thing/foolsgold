import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// /api goes to the switchboard with the prefix stripped, the same shape Caddy serves in production.
// Without SWITCHBOARD_URL it goes to the local mock in mock/server.ts.
const target = process.env.SWITCHBOARD_URL ?? 'http://localhost:8798';

export default defineConfig({
  plugins: [react()],
  // Read the shared contract from source, so a fresh clone runs without building shared/ first.
  resolve: { alias: { '@fools-gold/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)) } },
  server: {
    host: true,
    port: 5180,
    proxy: {
      '/api': { target, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
    },
  },
  preview: { port: 5180 },
});
