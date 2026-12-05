/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { asciiLabPlugin } from './scripts/asciiLabPlugin.ts'

// https://vite.dev/config/
export default defineConfig({
  // asciiLabPlugin's save/load endpoints only run on the dev server.
  plugins: [react(), asciiLabPlugin()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
