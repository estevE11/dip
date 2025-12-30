import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import process from 'node:process'

// https://vite.dev/config/
export default defineConfig(() => {
  return {
    /**
     * GitHub Pages serves under `/<repo>/`, so we set BASE_PATH in:
     * - `npm run predeploy` (for `gh-pages`)
     * - the GitHub Actions deploy workflow
     */
    base: process.env.BASE_PATH ?? '/',
    plugins: [react(), tailwindcss()],
  }
})
