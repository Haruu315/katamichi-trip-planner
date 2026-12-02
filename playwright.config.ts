import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:4179',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'PORT=4179 TOYOTA_ENABLED=false node dist/server/index.js',
    url: 'http://127.0.0.1:4179/api/health',
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
