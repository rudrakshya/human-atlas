import { defineConfig } from 'vite';

export default defineConfig({
  // Relative addresses, so the built site works at any path: at the root of a
  // domain, or under /human-atlas/ on GitHub Pages.
  base: './',
  server: { port: 5183, strictPort: false },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
