import { defineConfig } from 'vite'

// Relative asset paths let the built game run from any folder on any host.
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } })
