import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The home page needs Firebase for live data, so the main chunk stays large; the map, personal area and admin are lazy.
  build: { chunkSizeWarningLimit: 1000 },
})
