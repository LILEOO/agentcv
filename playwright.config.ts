import { defineConfig } from '@playwright/test';
import { resolveChromiumExecutablePath } from './packages/exporter/dist/index.js';

const executablePath = resolveChromiumExecutablePath();

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: 0,
  workers: 1,
  use: {
    headless: true,
    viewport: { width: 1440, height: 900 },
    launchOptions: executablePath ? { executablePath } : undefined,
  },
});
