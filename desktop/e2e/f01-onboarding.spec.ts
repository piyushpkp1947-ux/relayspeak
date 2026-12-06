import { test, expect } from '@playwright/test';
import { assertAccessible, attachRuntimeGuards } from './helpers';

test.describe('F01 Direct Launch & Optional Setup Wizard', () => {
  test.beforeEach(async ({ page }) => {
    attachRuntimeGuards(page);
  });

  test('F01-H1 launches straight into workspace with zero login gate and completes 2-step setup wizard', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /relayspeak workspace/i })).toBeVisible();
    await assertAccessible(page);

    await page.goto('/?screen=S02');
    await expect(page.getByRole('heading', { name: /check your microphone/i })).toBeVisible();
    await assertAccessible(page);
    await page.getByRole('button', { name: /continue to hotkey/i }).click();

    await page.goto('/?screen=S03');
    await expect(page.getByRole('heading', { name: /try your windows hotkey/i })).toBeVisible();
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await page.getByRole('button', { name: /release & insert/i }).click();
    await expect(page.getByText(/test dictation inserted cleanly/i)).toBeVisible();
    await assertAccessible(page);

    await page.getByRole('button', { name: /finish setup/i }).click();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /relayspeak workspace/i })).toBeVisible();
  });

  test('F01-N1 denied microphone blocks continuation until recovered', async ({ page }) => {
    await page.goto('/?screen=S02');
    await page.getByRole('button', { name: /simulate denied state/i }).click();
    await expect(page.getByText(/windows microphone access blocked/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /continue to hotkey/i })).toBeDisabled();

    await page.getByRole('button', { name: /retry check/i }).click();
    await expect(page.getByRole('button', { name: /continue to hotkey/i })).toBeEnabled();
  });
});
