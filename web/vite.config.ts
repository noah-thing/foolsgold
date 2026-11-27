import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, API calls go to the switchboard (or the mock in scripts/mock-switchboard.ts).
// Point SWITCHBOARD_URL at the real one when it is up.
const target = process.env.SWITCHBOARD_URL ?? 'http://localhost:8787';
const api = { target, changeOrigin: true };

export default defineConfig({
  plugins: [react()],
  server: {
    // Listen on the LAN too, so phones in the room can open the dev server.
    host: true,
    port: 5173,
    proxy: {
      // Only API requests are proxied. Browser page loads (Accept: text/html) for
      // client routes stay with Vite, so /attempts can never shadow a page route.
      '/api': { ...api, rewrite: (p) => p.replace(/^\/api/, '') },
    },
  },
});
