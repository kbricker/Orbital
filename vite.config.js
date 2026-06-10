import { defineConfig } from 'vite';

// ORBITAL is a static single-page canvas game. `base: './'` makes the built
// asset paths relative, so the dist/ bundle runs from any host or subpath
// (GitHub Pages, itch.io, a plain file server) without reconfiguration.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2020',
  },
});
