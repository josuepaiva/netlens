import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    proxy: { '/api': 'http://127.0.0.1:8765' },
  },
  test: {
    include: ['src/**/*.test.{js,jsx}'], // os e2e (e2e/*.spec.js) sao do Playwright
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
  },
})
