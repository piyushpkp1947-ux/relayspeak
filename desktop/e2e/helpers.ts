import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export function attachRuntimeGuards(page: Page): void {
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      throw new Error(`Console error: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    throw new Error(`Page error: ${err.message}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 500) {
      throw new Error(`HTTP ${res.status()} on ${res.url()}`);
    }
  });
}

export async function assertAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}
