import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { singleFile } from './build/singleFile'

export default defineConfig({
  plugins: [vue(), singleFile()],
  publicDir: false,
  // Keep significant spaces in PDF cross-reference strings escaped across LF/CRLF checkouts.
  esbuild: { supported: { 'template-literal': false } },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    target: 'es2022',
    cssCodeSplit: false,
    // Only inline resources are allowed; keep unrelated files out of the build.
    emptyOutDir: false,
    rollupOptions: {
      input: 'src/app/main.ts',
      output: { format: 'iife', inlineDynamicImports: true }
    }
  }
})
