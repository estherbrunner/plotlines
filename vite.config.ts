import { defineConfig } from 'vite'

// the 3D land; the market test still builds and runs with `npm start`
export default defineConfig({
  appType: 'mpa',
  build: { outDir: 'build', target: 'es2022', rollupOptions: { input: { land: 'land.html' } } },
  worker: { format: 'es' },
  plugins: [{
    // index.html is the market test, which needs its tsc build; the dev server opens the land instead
    name: 'land-first',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const [path, query] = (req.url ?? '').split('?')
        if (path === '/' || path === '/index.html') req.url = '/land.html' + (query ? `?${query}` : '')
        next()
      })
    },
  }],
})
