import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';

export default defineConfig({
  main: {
    build: {
      outDir: 'out/main',
      emptyOutDir: true,
      lib: {
        entry: resolve(__dirname, 'src/main/index.ts'),
        formats: ['es'],
      },
      rollupOptions: {
        external: ['electron', 'electron-updater', 'playwright-core'],
        output: {
          entryFileNames: 'index.mjs',
          banner:
            "import { createRequire as __agentcvCreateRequire } from 'node:module'; const require = __agentcvCreateRequire(import.meta.url);",
        },
      },
    },
  },
  preload: {
    build: {
      outDir: 'out/preload',
      emptyOutDir: true,
      lib: {
        entry: resolve(__dirname, 'src/preload/index.ts'),
        formats: ['cjs'],
      },
      rollupOptions: {
        external: ['electron'],
        output: {
          entryFileNames: 'index.cjs',
        },
      },
    },
  },
});
