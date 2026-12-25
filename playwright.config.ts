import { defineConfig, devices } from '@playwright/test';

const port = 7790;

/** Browser tests against the built app. Every test plays with several phones at once. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 40_000,
  use: {
    ...devices['Pixel 7'],
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && npm start',
    url: `http://localhost:${port}/healthz`,
    env: { PORT: String(port), DATA_DIR: `test-results/data-${Date.now()}` },
  },
});
