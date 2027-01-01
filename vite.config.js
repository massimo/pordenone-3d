import { defineConfig } from 'vite'
import vehicles from './api/vehicles.js'
import ics from './api/ics.js'
// Run the serverless function locally, so `npm run dev` behaves like production.
const api = s => { s.middlewares.use('/api/vehicles', (q, r) => { r.status = c => (r.statusCode = c, r); r.json = o => (r.setHeader('content-type', 'application/json'), r.end(JSON.stringify(o))); vehicles(q, r) }); s.middlewares.use('/api/ics', (q, r) => ics(q, r)) }
export default defineConfig({ plugins: [{ name: 'api', configureServer: api, configurePreviewServer: api }], build: { target: 'es2022', chunkSizeWarningLimit: 1500 } })
