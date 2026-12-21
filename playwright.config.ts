import { defineConfig } from '@playwright/test'

const baseURL = process.env.TEST_URL || 'http://127.0.0.1:5186/'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: {
    baseURL,
    channel: process.env.CHROME_CHANNEL || undefined,
    viewport: { width: 1440, height: 940 },
    trace: 'retain-on-failure',
  },
  webServer: process.env.TEST_URL
    ? undefined
    : {
        command: 'npm run dev -- --host 127.0.0.1 --port 5186 --strictPort',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
      },
})
