import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

const mobileHost = (globalThis as typeof globalThis & {
  process?: { env?: Record<string, string | undefined> }
}).process?.env?.TAURI_DEV_HOST

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    host: mobileHost || false,
    port: 1420,
    strictPort: true,
    hmr: mobileHost ? { protocol: 'ws', host: mobileHost, port: 1421 } : undefined,
  },
  envPrefix: ['VITE_', 'TAURI_'],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
})
