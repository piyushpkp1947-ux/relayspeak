import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const cachedHeadlessShell = path.join(
  process.env.LOCALAPPDATA || '',
  'ms-playwright',
  'chromium_headless_shell-1243',
  'chrome-headless-shell-win64',
  'chrome-headless-shell.exe'
);
const cachedChrome = path.join(
  process.env.LOCALAPPDATA || '',
  'ms-playwright',
  'chromium-1243',
  'chrome-win64',
  'chrome.exe'
);
const executablePath = fs.existsSync(cachedHeadlessShell)
  ? cachedHeadlessShell
  : fs.existsSync(cachedChrome)
  ? cachedChrome
  : undefined;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 20_000,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5185',
    trace: 'on-first-retry',
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: 'npx vite preview --host 127.0.0.1 --port 5185 --strictPort',
    url: 'http://127.0.0.1:5185',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
