import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  retries: 0,
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1440, height: 900 },
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: 'node server/src/database/seed.js --reset && node server/src/server.js',
      port: 5000,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npm run dev --workspace=client -- --port 5173',
      port: 5173,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
