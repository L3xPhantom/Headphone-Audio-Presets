import { defineConfig, devices } from '@playwright/test';

/** Audio engine tests in a real browser. They bundle their own page, so no web server runs. */
export default defineConfig({
  testDir: './e2e/engine',
  outputDir: 'test-results/engine',
  timeout: 60_000,
  workers: 2,
  forbidOnly: !!process.env.CI,
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
      },
    },
  ],
});
