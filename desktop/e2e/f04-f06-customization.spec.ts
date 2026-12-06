import { test, expect } from '@playwright/test';
import { assertAccessible, attachRuntimeGuards } from './helpers';

test.describe('F04-F06 Dictionary, Snippets, and Styles', () => {
  test.beforeEach(async ({ page }) => {
    attachRuntimeGuards(page);
  });

  test('F04-H1 and F04-E1 Dictionary add, emoji/accents search, duplicate rejection, refresh persist', async ({
    page,
  }) => {
    await page.goto('/?screen=S08');
    await assertAccessible(page);

    await page.getByRole('button', { name: /add term/i }).click();
    await page.getByLabel(/^term$/i).fill('Café Latte ☕');
    await page.getByLabel(/phonetic hint/i).fill('cafe latte');
    await page.getByRole('button', { name: /save term/i }).click();
    await expect(page.getByRole('heading', { name: 'Café Latte ☕' })).toBeVisible();

    await page.getByLabel(/search dictionary/i).fill('café');
    await expect(page.getByRole('heading', { name: 'Café Latte ☕' })).toBeVisible();
    await page.getByLabel(/search dictionary/i).fill('');

    await page.getByRole('button', { name: /add term/i }).click();
    await page.getByLabel(/^term$/i).fill('café latte ☕');
    await page.getByRole('button', { name: /save term/i }).click();
    await expect(page.getByText(/already in this dictionary/i)).toBeVisible();
    await page.getByRole('button', { name: /cancel/i }).click();

    await page.reload();
    await page.getByRole('button', { name: /^dictionary/i }).click();
    await expect(page.getByRole('heading', { name: 'Café Latte ☕' })).toBeVisible();
  });

  test('F05-H1, F05-N1, F05-E1 Snippets validation, bulk import, and spoken trigger expansion', async ({
    page,
  }) => {
    await page.goto('/?screen=S09');
    await assertAccessible(page);

    await page.getByRole('button', { name: /add snippet/i }).click();
    await page.getByLabel(/spoken trigger/i).fill('x'.repeat(61));
    await page.getByLabel(/expansion text/i).fill('too long trigger');
    await page.getByRole('button', { name: /save snippet/i }).click();
    await expect(page.getByText(/1 to 60 characters/i)).toBeVisible();

    await page.getByLabel(/spoken trigger/i).fill('intro note');
    await page.getByLabel(/expansion text/i).fill('Thanks for trying RelaySpeak on Windows!');
    await page.getByRole('button', { name: /save snippet/i }).click();
    await expect(page.getByRole('heading', { name: '"intro note"' })).toBeVisible();

    await page.getByRole('button', { name: /bulk import/i }).click();
    await page.getByRole('button', { name: /import rows/i }).click();
    await expect(page.getByText(/imported 2 snippets/i)).toBeVisible();

    await page.getByRole('button', { name: /home & insights/i }).click();
    await page.getByLabel(/spoken audio transcript/i).fill('intro note');
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await page.getByRole('button', { name: /release & insert/i }).click();
    await expect(page.getByLabel(/target text field/i)).toContainText(
      'Thanks for trying RelaySpeak on Windows!'
    );
  });

  test('F06-H1 Styles update applies to matching app', async ({ page }) => {
    await page.goto('/?screen=S10');
    await assertAccessible(page);

    await page.getByLabel(/formatting tone/i).nth(1).selectOption('very_casual');
    await page.getByRole('button', { name: /^save$/i }).nth(1).click();
    await expect(page.getByText(/saved email style profile/i)).toBeVisible();

    await page.getByRole('button', { name: /home & insights/i }).click();
    await page.getByLabel(/simulated target windows app/i).selectOption('Outlook.exe');
    await page.getByLabel(/spoken audio transcript/i).fill('quick check in on the release');
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await page.getByRole('button', { name: /release & insert/i }).click();
    await expect(page.getByText(/very_casual style/i)).toBeVisible();
  });
});
