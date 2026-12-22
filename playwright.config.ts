import { defineConfig, devices } from '@playwright/test';
import { apiURL, webURL } from './e2e/support/environment.js';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  outputDir: 'test-results',
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],
  use: {
    baseURL: webURL,
    actionTimeout: 7000,
    navigationTimeout: 15000,
    viewport: { width: 1440, height: 1000 },
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    // Authenticated request traces contain session credentials. Keep auth
    // in memory and retain screenshots and the result report instead.
    trace: 'off',
    video: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 1000 },
      },
      testIgnore: '**/mobile/**',
    },
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
      testMatch: '**/mobile/**/*.spec.ts',
    },
  ],
  webServer: [
    {
      command: 'node --import tsx e2e/support/server.ts',
      url: `${apiURL}/healthz`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'node e2e/support/frontend.mjs',
      url: webURL,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
