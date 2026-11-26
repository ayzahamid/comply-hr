import { defineConfig } from '@playwright/test'
import { resolve } from 'node:path'

const frontend = import.meta.dirname
const api = 'http://127.0.0.1:4304'
const baseURL = 'http://127.0.0.1:5304'
const gracefulShutdown = { signal: 'SIGTERM', timeout: 5000 } as const

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    baseURL,
    actionTimeout: 5000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: [
    {
      name: 'Rails E2E',
      cwd: resolve(frontend, '../backend'),
      command: 'bash script/e2e serve',
      url: api + '/up',
      reuseExistingServer: false,
      gracefulShutdown,
    },
    {
      name: 'Vite E2E',
      cwd: frontend,
      command: 'npm run dev -- --host 127.0.0.1 --port 5304 --strictPort',
      env: { VITE_API_PROXY_TARGET: api },
      url: baseURL,
      reuseExistingServer: false,
      gracefulShutdown,
    },
  ],
})
