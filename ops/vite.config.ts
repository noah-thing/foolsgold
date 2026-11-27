import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The console lives at /ops on the shared hostname. In dev the ops server runs on 8790 and
// Vite forwards the API to it, so the cookie and the stream behave as they do behind Caddy.
const opsServer = process.env.OPS_SERVER ?? 'http://127.0.0.1:8790';

export default defineConfig({
  base: '/ops/',
  plugins: [react()],
  server: {
    host: true,
    port: 5174,
    proxy: { '/ops/api': { target: opsServer } },
  },
});
