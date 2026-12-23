import { defineConfig } from 'vite'

// index.html is the city, land.html the empty land
export default defineConfig({
  appType: 'mpa',
  base: './',
  server: { port: 8080 },
  build: {
    outDir: 'dist', target: 'es2022', chunkSizeWarningLimit: 2000,
    // names without hashes, so a new version replaces the files of the last one
    rollupOptions: { input: { index: 'index.html', land: 'land.html' }, output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } },
  },
  worker: { format: 'es', rollupOptions: { output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js' } } },
})
