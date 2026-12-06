import { test, expect } from '@playwright/test';
import { assertAccessible, attachRuntimeGuards } from './helpers';

test.describe('F03 Command Mode inline rewrite', () => {
  test.beforeEach(async ({ page }) => {
    attachRuntimeGuards(page);
  });

  test('F03-H1 transforms selected text inline', async ({ page }) => {
    await page.goto('/?screen=S06');
    const target = page.getByLabel(/target text field/i);
    await target.fill(
      'This is a long draft paragraph that explains our schedule for the next two sprints in detail.'
    );
    await target.evaluate((el: HTMLTextAreaElement) => {
      el.focus();
      el.setSelectionRange(0, el.value.length);
    });
    await page.getByLabel(/spoken audio transcript/i).fill('make this shorter');
    await page.getByRole('button', { name: /command mode/i }).click();
    await page.getByRole('button', { name: /release & insert/i }).click();
    await expect(page.getByText(/inserted \d+ words/i)).toBeVisible();
  });

  test('F03-N1 disabling Command Mode in Privacy & Lab disables Home trigger', async ({ page }) => {
    await page.goto('/?screen=S14');
    await assertAccessible(page);

    const toggle = page.getByRole('switch', { name: /command mode \(beta\)/i });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');

    await page.getByRole('button', { name: /home & insights/i }).click();
    await expect(page.getByRole('button', { name: /command mode/i })).toBeDisabled();
  });
});
