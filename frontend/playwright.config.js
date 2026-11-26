import { defineConfig, devices } from '@playwright/test'

// Scenario server (backend/e2e_server.py): the real app with fake data sources.
const E2E_PORT = 8799
const COLLECTOR_PORT = 8765 // the real collector, which starts with Windows
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${E2E_PORT}`

if (new URL(baseURL).port === String(COLLECTOR_PORT)) {
  throw new Error(
    `The e2e tests never run against the real collector (port ${COLLECTOR_PORT}): ` +
      'they swap the scenario and would erase your history. Use the test server on port 8799.',
  )
}

const python = process.platform === 'win32' ? '..\\backend\\.venv\\Scripts\\python.exe' : '../backend/.venv/bin/python'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // one server, one scenario at a time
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
      grepInvert: /@mobile/,
    },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
  webServer: {
    // Builds the UI (the server serves it from frontend/dist) and starts the scenario server
    command: `npm run build && ${python} ../backend/e2e_server.py`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
