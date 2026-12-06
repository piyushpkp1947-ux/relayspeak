import { test, expect } from '@playwright/test';
import { assertAccessible, attachRuntimeGuards } from './helpers';

test.describe('F07 Scratchpad and AI Meeting Notetaker', () => {
  test.beforeEach(async ({ page }) => {
    attachRuntimeGuards(page);
  });

  test('F07-H1 Notetaker capture, action items, and Ask past meetings', async ({ page }) => {
    await page.goto('/?screen=S12');
    await assertAccessible(page);

    await page.getByLabel(/meeting title/i).fill('Architecture Review');
    await page.getByRole('button', { name: /start meeting capture/i }).click();
    await expect(page.getByText(/capturing .*locally|meeting capture active locally/i)).toBeVisible();
    await page.getByRole('button', { name: /stop & summarize/i }).click();

    await expect(
      page.getByRole('heading', { level: 2, name: 'Architecture Review' })
    ).toBeVisible();
    await page.getByRole('button', { name: /^action items \(/i }).click();
    const firstBox = page.getByRole('checkbox').first();
    await firstBox.click();
    await expect(firstBox).toBeChecked();

    await page.getByLabel(/ask past meetings/i).fill('SQLite');
    await page.getByRole('button', { name: /ask meetings/i }).click();
    await expect(page.getByText(/from "/i)).toBeVisible();
  });

  test('F07-E1 Scratchpad new tab, dictate line, and version snapshot', async ({ page }) => {
    await page.goto('/?screen=S11');
    await assertAccessible(page);

    await page.getByRole('button', { name: /new tab/i }).click();
    await page.getByLabel(/note title/i).fill('Release Ideas');
    await page.getByRole('button', { name: /dictate line/i }).click();
    await page.getByRole('button', { name: /save snapshot/i }).click();
    await page.getByRole('button', { name: /versions \(1\)/i }).click();
    await expect(page.getByRole('heading', { name: /version history/i })).toBeVisible();
  });
});
