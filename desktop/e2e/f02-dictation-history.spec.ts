import { test, expect } from '@playwright/test';
import { assertAccessible, attachRuntimeGuards } from './helpers';

test.describe('F02 Core dictation loop and History recovery', () => {
  test.beforeEach(async ({ page }) => {
    attachRuntimeGuards(page);
  });

  test('F02-H1 dictate cleans fillers and logs unlimited local History', async ({ page }) => {
    await page.goto('/?screen=S06');
    await assertAccessible(page);

    const input = page.getByLabel(/spoken audio transcript/i);
    await input.fill('um hello team uh please review SQLite RLS today');
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await expect(page.getByRole('region', { name: /floating dictation status bar/i })).toBeVisible();
    await page.getByRole('button', { name: /release & insert/i }).click();

    await expect(page.getByText(/inserted 7 words/i)).toBeVisible();
    await expect(page.getByLabel(/target text field/i)).toContainText(
      'Hello team please review SQLite RLS today'
    );
  });

  test('F02-E1 empty spoken transcript does not crash or add words', async ({ page }) => {
    await page.goto('/?screen=S06');
    await page.getByLabel(/spoken audio transcript/i).fill('   ');
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await page.getByRole('button', { name: /release & insert/i }).click();
    await expect(page.getByText(/inserted 0 words/i)).toBeVisible();
  });

  test('F02-E2 crash audio recovery in History persists across refresh', async ({ page }) => {
    await page.goto('/?screen=S07');
    await assertAccessible(page);

    await page.getByRole('button', { name: /recoverable \(1\)/i }).click();
    await page.getByRole('button', { name: /retry offline/i }).first().click();
    await expect(page.getByText(/recovered offline from encrypted audio clip/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /recoverable \(0\)/i })).toBeVisible();

    await page.reload();
    await page.getByRole('button', { name: /^history/i }).click();
    await expect(page.getByRole('button', { name: /recoverable \(0\)/i })).toBeVisible();
  });

  test('F02-N1 elevated Windows app triggers clipboard fallback banner', async ({ page }) => {
    await page.goto('/?screen=S06');
    await page.getByLabel(/simulated target windows app/i).selectOption('ElevatedAdminApp.exe (Admin)');
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await page.getByRole('button', { name: /release & insert/i }).click();
    await expect(page.getByText(/elevated window detected/i)).toBeVisible();
  });

  test('F02-N2 long multi-thousand-word offline dictations never hit any free-tier gate', async ({ page }) => {
    await page.goto('/?screen=S06');
    const longSpeech = Array.from({ length: 2150 }, () => 'word').join(' ');
    await page.getByLabel(/spoken audio transcript/i).fill(longSpeech);
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await page.getByRole('button', { name: /release & insert/i }).click();
    await expect(page.getByText(/inserted 2150 words/i)).toBeVisible();
  });
});
