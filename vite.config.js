import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import prerender from './scripts/prerender.js'

export default defineConfig(({ mode }) => ({
  plugins: [react(), prerender(loadEnv(mode, process.cwd(), 'VITE_'))],
}))
