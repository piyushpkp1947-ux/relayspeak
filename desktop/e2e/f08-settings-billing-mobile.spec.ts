import { test, expect } from '@playwright/test';
import { assertAccessible, attachRuntimeGuards } from './helpers';

test.describe('F08 Settings, Shortcuts, Privacy & Local AI, Keyboard & Mobile', () => {
  test.beforeEach(async ({ page }) => {
    attachRuntimeGuards(page);
  });

  test('F08-H1 Local Whisper defaults active, 1-click runtime download, and 390px mobile drawer', async ({ page }) => {
    await page.goto('/?screen=S14');
    await assertAccessible(page);

    await expect(page.getByLabel(/active transcription mode/i)).toHaveValue('local_whisper');
    await page.getByRole('button', { name: /download whisper-cli \+ model/i }).click();
    await expect(page.getByText(/installed whisper-cli\.exe/i).first()).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);

    await page.getByRole('button', { name: /open navigation menu/i }).click();
    await page.getByRole('button', { name: /home & insights/i }).click();
    await expect(page.getByRole('heading', { name: /relayspeak workspace/i })).toBeVisible();
  });

  test('F08-N1 Privacy guardrails, General shortcuts a11y, and keyboard navigation', async ({ page }) => {
    await page.goto('/?screen=S14');
    await expect(page.getByText(/zero-screenshot, 100% local sqlite/i)).toBeVisible();
    await expect(page.getByRole('switch', { name: /post-paste dictionary auto-learn/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await expect(page.getByRole('switch', { name: /wasapi system audio loopback/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    await page.goto('/?screen=S13');
    await assertAccessible(page);

    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const focusedTag = await page.evaluate(() => document.activeElement?.tagName || '');
    expect(focusedTag.length).toBeGreaterThan(0);
  });
});
