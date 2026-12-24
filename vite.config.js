import { defineConfig } from 'vite'

// Relative asset paths let the built game run from any folder on any host.
// While you work on the game, `npm start` runs the server for shared shops.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 900 },
  server: { proxy: { '/ws': { target: 'ws://127.0.0.1:8793', ws: true } } },
})
