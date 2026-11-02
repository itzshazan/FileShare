import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { chunkSizeWarningLimit: 600 },
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  server: {
    port: 5173,
    // When the FastAPI backend is running locally, set VITE_USE_MOCK=false and requests to /api are proxied.
    proxy: { '/api': { target: 'http://localhost:8000', changeOrigin: true } },
  },
})
