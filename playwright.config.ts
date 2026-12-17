import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: 0,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:8123', trace: 'retain-on-failure' },
  webServer: {
    command: 'npx tsx packages/server/src/index.ts',
    url: 'http://127.0.0.1:8123/health',
    reuseExistingServer: !process.env.CI,
    env: { PORT: '8123', HOST: '127.0.0.1', CLIENT_DIST: 'packages/client/dist' },
  },
  projects: [{
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] },
      permissions: ['microphone'],
    },
  }],
});

