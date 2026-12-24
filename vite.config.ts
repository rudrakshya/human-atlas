import { defineConfig } from 'vite';

export default defineConfig({
  // Relative addresses, so the built site works at any path: at the root of a
  // domain, as on atlas.rudrakshyabarman.com, or in a folder.
  base: './',
  server: { port: 5183, strictPort: false },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
