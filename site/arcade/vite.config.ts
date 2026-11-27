import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The arcade is a second app over the same lib/ and the same /api proxy as site/.
const target = process.env.SWITCHBOARD_URL ?? 'http://localhost:8798';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [react()],
  resolve: { alias: { '@fools-gold/shared': fileURLToPath(new URL('../../shared/src/index.ts', import.meta.url)) } },
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    host: true,
    port: 5181,
    fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] },
    proxy: {
      '/api': { target, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
    },
  },
  preview: { port: 5181 },
});
