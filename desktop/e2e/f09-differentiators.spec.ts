import { test, expect } from '@playwright/test';
import { assertAccessible, attachRuntimeGuards } from './helpers';

test.describe('F09 Privacy-First Local/BYOK, Ergonomics & Audio Recovery Differentiators', () => {
  test.beforeEach(async ({ page }) => {
    attachRuntimeGuards(page);
  });

  test('F09-H1 Local Offline default, 1-click BYOK provider switch, and strict hardware guardrails', async ({ page }) => {
    await page.goto('/?screen=S14');
    await assertAccessible(page);

    await expect(page.getByRole('switch', { name: /mic active only while push-to-talk/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await expect(page.getByRole('switch', { name: /suspend idle overlay renderer/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    // Switch seamlessly to BYOK & save key in secure local vault
    await page.getByLabel(/active transcription mode/i).selectOption('byok_cloud');
    await page.getByLabel(/provider \(windows credential manager\)/i).selectOption('groq');
    await page.getByLabel(/api key/i).fill('gsk_local_test_key_4321');
    await page.getByRole('button', { name: /save byok key/i }).click();
    await expect(page.getByText(/stored: ••••4321/i)).toBeVisible();

    await page.getByRole('button', { name: /home & insights/i }).click();
    const longSpeech = Array.from({ length: 650 }, () => 'alpha').join(' ');
    await page.getByLabel(/spoken audio transcript/i).fill(longSpeech);
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await expect(page.getByText(/live stream:/i)).toBeVisible();
    await page.getByRole('button', { name: /release & insert/i }).click();
    await expect(page.getByText(/inserted 650 words/i)).toBeVisible();
  });

  test('F09-H2 Single-key/Mouse4 hotkeys, custom overlay dock hidden when idle, and math preservation', async ({ page }) => {
    await page.goto('/?screen=S13');
    await assertAccessible(page);

    await expect(page.getByRole('switch', { name: /launch at windows login/i })).toHaveAttribute(
      'aria-checked',
      'false'
    );

    await page.getByRole('button', { name: 'Set Push-to-Talk shortcut to Mouse4' }).click();
    await expect(page.getByRole('button', { name: 'Mouse4', exact: true }).first()).toBeVisible();

    await page.getByLabel(/floating status pill dock position/i).selectOption('tray-hidden');
    await expect(page.getByRole('region', { name: /floating dictation status bar/i })).toBeHidden();

    await page.getByRole('button', { name: /home & insights/i }).click();
    await page.getByLabel(/simulated target windows app/i).selectOption('Code.exe');
    await page
      .getByLabel(/spoken audio transcript/i)
      .fill('uh check $HOME and verify O(n log n) with x^2 + y^2 = r^2 and --max-instances=1');
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await page.getByRole('button', { name: /release & insert/i }).click();
    const target = page.getByLabel(/target text field/i);
    await expect(target).toContainText('$HOME');
    await expect(target).toContainText('O(n log n)');
    await expect(target).toContainText('--max-instances=1');
  });

  test('F09-H3 Simulated interrupted capture saves encrypted buffer and supports 1-click offline retry', async ({ page }) => {
    await page.goto('/?screen=S06');
    await page.getByLabel(/spoken audio transcript/i).fill('capture crucial architecture decision offline');
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await page.getByRole('button', { name: /simulate dropped capture/i }).click();
    await expect(page.getByText(/encrypted raw clip saved locally/i)).toBeVisible();

    await page.getByRole('button', { name: /^history/i }).click();
    await page.getByRole('button', { name: /recoverable \(2\)/i }).click();
    await page.getByRole('button', { name: /retry offline/i }).first().click();
    await expect(page.getByText(/recovered offline from encrypted audio clip/i).first()).toBeVisible();
    await page.getByRole('button', { name: /^all \(/i }).click();
    await expect(page.getByText(/capture crucial architecture decision offline/i).first()).toBeVisible();
  });

  test('F09-H4 Cross-device E2EE Shared Folder & WebDAV sync controls work cleanly in S14', async ({ page }) => {
    await page.goto('/?screen=S14');
    await page.getByLabel(/sync transport/i).selectOption('folder');
    await page.getByRole('button', { name: /choose sync folder/i }).click();
    await expect(page.getByText(/selected sync folder:/i)).toBeVisible();

    await page.getByLabel(/e2ee sync passphrase/i).fill('sync-pass-123');
    await page.getByRole('button', { name: /save & sync now/i }).click();
    await expect(page.getByText(/encrypted e2ee sync completed cleanly/i)).toBeVisible();
  });

  test('F09-H5 Optional Local Ollama (llama3.2/qwen2.5), high-accuracy GGML models, and BYOK LLM post-processor switcher in S14', async ({ page }) => {
    await page.goto('/?screen=S14');
    await page.getByLabel(/on-device whisper\.cpp ggml model/i).selectOption('whisper-large-v3-turbo-q5_0');
    await expect(page.getByLabel(/on-device whisper\.cpp ggml model/i)).toHaveValue('whisper-large-v3-turbo-q5_0');

    await page.getByLabel(/post-processing ai engine/i).selectOption('ollama');
    await expect(page.getByLabel(/ollama endpoint url/i)).toHaveValue('http://127.0.0.1:11434');
    await page.getByLabel(/ollama model/i).selectOption('qwen2.5:3b');
    await expect(page.getByRole('button', { name: /check ollama/i })).toBeVisible();

    await page.getByLabel(/post-processing ai engine/i).selectOption('byok_llm');
    await page.getByLabel(/byok cloud llm provider/i).selectOption('gemini');

    await page.getByRole('button', { name: /home & insights/i }).click();
    await expect(page.getByRole('button', { name: /\+ byok llm \(gemini\)/i })).toBeVisible();
  });

  test('F09-H6 IDE @filename and camelCase symbol tagging resolves spoken project files in Cursor/VS Code', async ({ page }) => {
    await page.goto('/?screen=S13');
    await expect(page.getByRole('switch', { name: /ide @filename & symbol tagging/i })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await page.getByRole('button', { name: /choose project folder/i }).click();
    await expect(page.getByText(/indexed \d+ files/i)).toBeVisible();

    await page.getByRole('button', { name: /home & insights/i }).click();
    await page.getByLabel(/simulated target windows app/i).selectOption('Cursor.exe');
    await page
      .getByLabel(/spoken audio transcript/i)
      .fill('update data layer dot ts and fix clean dictated text inside sync engine');
    await page.getByRole('button', { name: /hold \/ start dictation/i }).click();
    await page.getByRole('button', { name: /release & insert/i }).click();

    const target = page.getByLabel(/target text field/i);
    await expect(target).toContainText('@dataLayer.ts');
    await expect(target).toContainText('cleanDictatedText');
    await expect(target).toContainText('SyncEngine');
  });
});
