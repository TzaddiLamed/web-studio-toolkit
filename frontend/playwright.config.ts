import { defineConfig, devices } from '@playwright/test'
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * End-to-end tests: start a real backend + frontend on SEPARATE ports
 * (8766 / 5174) with a throwaway data folder, so they never touch your real
 * data and can run while `npm run dev` is running.
 */
const API_PORT = '8766'
const WEB_PORT = 5174

// A FRESH data folder (database, uploads) for every test run, so results never
// depend on leftovers from earlier runs. Old run folders are removed here.
const E2E_ROOT = join(tmpdir(), 'studio-toolkit-e2e')
const DATA_DIR = (process.env.STUDIO_E2E_DATA_DIR ??= join(E2E_ROOT, `run-${Date.now()}`))
if (!process.env.TEST_WORKER_INDEX) {
  mkdirSync(E2E_ROOT, { recursive: true })
  for (const old of readdirSync(E2E_ROOT)) {
    const path = join(E2E_ROOT, old)
    if (path !== DATA_DIR) rmSync(path, { recursive: true, force: true })
  }
}

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    acceptDownloads: true,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: `node ../scripts/py.mjs -m uvicorn app.main:app --port ${API_PORT} --app-dir backend`,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      env: { STUDIO_DATA_DIR: DATA_DIR },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // --bypass-lock: allows running alongside your `npm run dev` Vite server
      command: `npx vite --host 127.0.0.1 --port ${WEB_PORT} --strictPort --bypass-lock`,
      url: `http://127.0.0.1:${WEB_PORT}`,
      env: { STUDIO_API_PORT: API_PORT },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
