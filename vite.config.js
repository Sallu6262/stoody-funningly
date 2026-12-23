import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    // Once the title loads, practice runs must not need a second script fetch.
    // The assessed build still drops the practice adapter at compile time.
    rollupOptions: { output: { inlineDynamicImports: true } },
    sourcemap: false,
    target: 'es2020',
    chunkSizeWarningLimit: 700,
    reportCompressedSize: true
  }
})
