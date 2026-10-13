import { defineConfig, devices } from '@playwright/test'

// Servidor de cenarios (backend/e2e_server.py): app de verdade com fontes de dados falsas.
const E2E_PORT = 8799
const COLLECTOR_PORT = 8765 // o coletor de verdade, que roda junto com o Windows
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${E2E_PORT}`

if (new URL(baseURL).port === String(COLLECTOR_PORT)) {
  throw new Error(
    `Os testes e2e nunca rodam contra o coletor de verdade (porta ${COLLECTOR_PORT}): ` +
      'eles trocam o cenário e apagariam o seu histórico. Use o servidor de testes na porta 8799.',
  )
}

const python = process.platform === 'win32' ? '..\\backend\\.venv\\Scripts\\python.exe' : '../backend/.venv/bin/python'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // um servidor, um cenario por vez
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
      grepInvert: /@celular/,
    },
    { name: 'celular', use: { ...devices['Pixel 7'] }, grep: /@celular/ },
  ],
  webServer: {
    // Compila a interface (o servidor a serve de frontend/dist) e sobe o servidor de cenarios
    command: `npm run build && ${python} ../backend/e2e_server.py`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
