import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        background: 'src/background/index.ts',
        popup: 'src/popup/popup.html',
        options: 'src/options/options.html',
        offscreen: 'src/offscreen/offscreen.html',
      },
      output: { entryFileNames: '[name].js' },
    },
  },
  test: { environment: 'node' }, // DOM tests opt in per file with `// @vitest-environment happy-dom`
});
