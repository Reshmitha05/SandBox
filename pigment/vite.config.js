import { defineConfig } from 'vite';

// Relative base so the build works from any folder: itch.io zip, Vercel, GitHub Pages.
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 700 }
});
