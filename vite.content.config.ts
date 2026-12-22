import { defineConfig } from 'vite';

// The content script is one classic script (IIFE, no import/export): manifest content scripts cannot be modules (D-02).
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    copyPublicDir: false,
    lib: { entry: 'src/content/index.ts', formats: ['iife'], name: 'watchmark', fileName: () => 'content.js' },
  },
});
