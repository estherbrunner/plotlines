import { defineConfig } from 'vite'
import { site } from './src/site.ts'

// the game alone, as it goes to the website. Names with hashes, so browsers can keep the files; paths are relative, so it runs in any folder
export default defineConfig({
  base: './',
  plugins: [site()],
  build: { outDir: 'site', target: 'es2022', cssTarget: ['chrome123', 'firefox120', 'safari17.5'], chunkSizeWarningLimit: 2000, license: { fileName: 'licenses.md' }, rollupOptions: { input: 'index.html' } },
  worker: { format: 'es' },
})
