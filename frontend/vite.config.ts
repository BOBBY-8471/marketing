import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  build: { outDir: '../dist', emptyOutDir: true },
  server: {
    fs: {
      allow: ['frontend', 'shared', 'node_modules'].map((p) =>
        fileURLToPath(new URL('../' + p, import.meta.url)),
      ),
    },
  },
})
