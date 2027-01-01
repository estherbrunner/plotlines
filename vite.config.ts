import { defineConfig } from 'vite'
import { inbox } from './src/inbox.ts'

// index.html is the city, land.html the empty land, buildings.html the pattern book of buildings, plots.html a test of how blocks are divided, streets.html a test of lanes and junctions
export default defineConfig({
  appType: 'mpa',
  base: './',
  plugins: [inbox()],
  server: { port: 8080, watch: { ignored: ['**/inbox/**'] } },
  build: {
    outDir: 'dist', target: 'es2022', chunkSizeWarningLimit: 2000,
    // names without hashes, so a new version replaces the files of the last one
    rollupOptions: { input: { index: 'index.html', land: 'land.html', buildings: 'buildings.html', plots: 'plots.html', streets: 'streets.html' }, output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } },
  },
  worker: { format: 'es', rollupOptions: { output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js' } } },
})
