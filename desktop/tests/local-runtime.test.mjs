import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { LocalRecoveryStore } = require('../electron/localRecoveryStore.cjs');
const { LocalStateStore } = require('../electron/localStateStore.cjs');
const { ByokCredentialStore } = require('../electron/credentialStore.cjs');
const { LocalWhisperRunner } = require('../electron/localWhisperRunner.cjs');
const { SyncEngine, encryptSyncBundle, decryptSyncBundle, mergeWorkspacePayloads } = require('../electron/syncEngine.cjs');
const { checkOllamaStatus, postProcessWithLlm } = require('../electron/llmPostProcessor.cjs');
const { indexWorkspaceFolder } = require('../electron/ideWorkspaceIndex.cjs');
const { VK_MAP, parseHotkeyToVirtualKeys } = require('../electron/win32InputHook.cjs');
const { WasapiMeetingBridge, extractLearnedDictionaryTerms } = require('../electron/wasapiBridge.cjs');

test('LocalStateStore persists workspace settings, history, and dictionary in node:sqlite', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-sqlite-'));
  const store = new LocalStateStore(tmpDir);
  try {
    assert.equal(store.loadPayload(), null);
    const sample = {
      onboardingStep: 'complete',
      settings: { sttEngine: 'local_whisper', localModelId: 'whisper-tiny.en' },
      history: [{ id: 'dic_1', cleanedTranscript: 'Hello world' }],
      dictionary: [{ id: 'dict_1', term: 'RelaySpeak', source: 'manual' }],
      snippets: [{ id: 'snip_1', triggerPhrase: 'hi', expansionText: 'Hello!' }],
      styles: [{ id: 'sty_1', appCategory: 'code', tone: 'technical' }],
      scratchpad: [{ id: 'pad_1', title: 'Notes', contentMarkdown: '# Test' }],
      meetings: [{ id: 'mtg_1', title: 'Sync', status: 'ready' }],
    };
    const res = store.savePayload(sample);
    assert.equal(res.ok, true);
    store.close();

    const reopened = new LocalStateStore(tmpDir);
    const loaded = reopened.loadPayload();
    reopened.close();

    assert.ok(loaded);
    assert.equal(loaded.onboardingStep, 'complete');
    assert.equal(loaded.settings.sttEngine, 'local_whisper');
    assert.equal(loaded.history[0].cleanedTranscript, 'Hello world');
    assert.equal(loaded.dictionary[0].term, 'RelaySpeak');
    assert.equal(loaded.meetings[0].title, 'Sync');
  } finally {
    store.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('LocalRecoveryStore encrypts raw audio clips at rest and decrypts accurately', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-recovery-'));
  const store = new LocalRecoveryStore(tmpDir);
  try {
    const plainAudio = Buffer.from('RAW_PCM_AUDIO_TEST_FRAME_0123456789');
    const saved = store.saveClip('dic_test_01', plainAudio, 4200, 'audio/webm');

    assert.equal(saved.encrypted, true);
    assert.ok(fs.existsSync(saved.path));

    const diskBytes = fs.readFileSync(saved.path);
    assert.equal(diskBytes.includes(plainAudio), false);

    const pending = store.listPendingClips();
    assert.equal(pending.length, 1);
    assert.equal(pending[0].entry_id, 'dic_test_01');

    const restored = store.readClip('dic_test_01');
    assert.ok(restored);
    assert.equal(restored.buffer.toString('utf8'), plainAudio.toString('utf8'));

    store.markRecovered('dic_test_01');
    assert.equal(store.listPendingClips().length, 0);
  } finally {
    store.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ByokCredentialStore protects API keys with DPAPI / safeStorage without leaking secrets in status', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-cred-'));
  try {
    const vault = new ByokCredentialStore(tmpDir, null);
    const secret = 'sk-test-byok-9988776655';
    const status = vault.setKey('openai', secret);

    assert.equal(status.stored, true);
    assert.equal(status.last4, '6655');

    const readStatus = vault.getStatus('openai');
    assert.equal(readStatus.stored, true);
    assert.equal(readStatus.last4, '6655');
    assert.equal(JSON.stringify(readStatus).includes(secret), false);

    assert.equal(vault.getSecret('openai'), secret);

    vault.clearKey('openai');
    assert.equal(vault.getStatus('openai').stored, false);
    assert.equal(vault.getSecret('openai'), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('LocalWhisperRunner downloads and extracts whisper-cli.exe + ggml model offline cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-models-'));
  const fixtureDir = path.join(tmpDir, 'fixtures');
  const stageDir = path.join(fixtureDir, 'bin_stage');
  fs.mkdirSync(stageDir, { recursive: true });
  const fakeExeName = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
  const fakeExePath = path.join(stageDir, fakeExeName);
  const zipPath = path.join(fixtureDir, 'whisper-bin-x64.zip');
  fs.writeFileSync(fakeExePath, 'MZ_MOCK_WHISPER_CLI');
  if (process.platform === 'win32') {
    execFileSync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${stageDir.replace(/'/g, "''")}', '${zipPath.replace(/'/g, "''")}')`,
    ]);
  } else {
    execFileSync('zip', ['-j', zipPath, fakeExePath]);
  }
  const zipBytes = fs.readFileSync(zipPath);
  const modelBytes = Buffer.from('GGML_MOCK_MODEL_WEIGHTS');

  const server = http.createServer((req, res) => {
    if (req.url === '/binary.zip') {
      res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': zipBytes.length });
      res.end(zipBytes);
    } else if (req.url === '/ggml-tiny.en.bin') {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': modelBytes.length });
      res.end(modelBytes);
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const runner = new LocalWhisperRunner(path.join(tmpDir, 'appdata'));
    assert.equal(runner.getStatus().available, false);

    const events = [];
    const status = await runner.downloadRuntime(
      'whisper-tiny.en',
      (evt) => events.push(evt),
      {
        binaryUrl: `http://127.0.0.1:${port}/binary.zip`,
        modelUrl: `http://127.0.0.1:${port}/ggml-tiny.en.bin`,
      }
    );

    assert.equal(status.available, true);
    assert.equal(status.binaryInstalled, true);
    assert.ok(status.models.includes('whisper-tiny.en'));
    assert.ok(events.some((e) => e.stage === 'done' && e.percent === 100));

    assert.deepEqual(VK_MAP.Mouse4, [0x05]);
    assert.deepEqual(VK_MAP.Mouse5, [0x06]);
    assert.deepEqual(VK_MAP.F8, [0x77]);
    assert.deepEqual(parseHotkeyToVirtualKeys('Ctrl+Win'), [[0x11], [0x5b, 0x5c]]);
    assert.deepEqual(parseHotkeyToVirtualKeys('Mouse4'), [[0x05]]);
  } finally {
    server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('WasapiMeetingBridge persists meeting clips and extractLearnedDictionaryTerms finds corrected jargon', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-wasapi-'));
  try {
    const bridge = new WasapiMeetingBridge(tmpDir);
    const endpoints = await bridge.listAudioEndpoints();
    assert.ok(Array.isArray(endpoints.captureDevices));
    assert.ok(endpoints.captureDevices.length >= 1);

    const session = bridge.startSession('mtg_test_01', 'Sprint Sync');
    assert.equal(session.meetingId, 'mtg_test_01');
    const finished = bridge.finishSession('mtg_test_01', Buffer.from('WEBM_MEETING_STREAM'));
    assert.equal(finished.byteLength, 19);
    assert.ok(fs.existsSync(finished.filePath));

    const learned = extractLearnedDictionaryTerms(
      'please check superbase row level security',
      'please check Supabase RLS policy and PostgREST'
    );
    assert.ok(learned.includes('Supabase'));
    assert.ok(learned.includes('RLS'));
    assert.ok(learned.includes('PostgREST'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('SyncEngine encrypts bundles with PBKDF2+AES-256-GCM and merges multi-device workspaces cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-sync-'));
  const devADir = path.join(tmpDir, 'deviceA');
  const devBDir = path.join(tmpDir, 'deviceB');
  const sharedFolder = path.join(tmpDir, 'shared_icloud');
  try {
    const syncA = new SyncEngine(devADir, null);
    const syncB = new SyncEngine(devBDir, null);
    syncA.configure({ mode: 'folder', folderPath: sharedFolder, passphrase: 'team-secret-pass' });
    syncB.configure({ mode: 'folder', folderPath: sharedFolder, passphrase: 'team-secret-pass' });

    const payloadA = {
      dictionary: [{ id: 'd1', term: 'PostgreSQL', createdAt: '2026-01-01T10:00:00.000Z' }],
      snippets: [{ id: 's1', triggerPhrase: 'sig', expansionText: 'Best, Windows', updatedAt: '2026-01-01T10:00:00.000Z' }],
      styles: [],
      scratchpad: [],
      history: [],
      meetings: [],
    };
    await syncA.syncNow(payloadA);

    const payloadB = {
      dictionary: [{ id: 'd2', term: 'CoreAudio', createdAt: '2026-01-01T10:05:00.000Z' }],
      snippets: [{ id: 's1', triggerPhrase: 'sig', expansionText: 'Best, MacBook', updatedAt: '2026-01-01T10:05:00.000Z' }],
      styles: [],
      scratchpad: [],
      history: [],
      meetings: [],
    };
    const resB = await syncB.syncNow(payloadB);
    assert.equal(resB.merged.dictionary.length, 2);
    assert.equal(resB.merged.snippets.find((s) => s.id === 's1').expansionText, 'Best, MacBook');

    const bundleRaw = fs.readFileSync(path.join(sharedFolder, 'relayspeak-sync.rpack.enc'), 'utf8');
    assert.equal(bundleRaw.includes('PostgreSQL'), false);
    const decrypted = decryptSyncBundle(bundleRaw, 'team-secret-pass');
    assert.equal(decrypted.dictionary.length, 2);

    const packJson = syncA.buildTeamPack(resB.merged, 'pack-key');
    const parsedPack = syncB.parseTeamPack(packJson, 'pack-key');
    assert.equal(parsedPack.type, 'relayspeak-team-pack');
    assert.equal(parsedPack.dictionary.length, 2);

    // Ensure tombstone removes older deleted entry across merge
    const mergedWithDelete = mergeWorkspacePayloads(
      { ...resB.merged, tombstones: { d1: '2026-01-02T00:00:00.000Z' } },
      payloadA,
      { syncHistory: false }
    );
    assert.equal(mergedWithDelete.dictionary.some((d) => d.id === 'd1'), false);

    // Ensure raw encryptSyncBundle rejects weak short passphrase
    assert.throws(() => encryptSyncBundle({}, '123'), /at least 6/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('LlmPostProcessor queries Ollama tags and rewrites via Ollama or BYOK OpenAI/Gemini/Groq cleanly', async () => {
  const server = http.createServer(async (req, res) => {
    if (req.url === '/api/tags') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ models: [{ name: 'llama3.2:3b' }, { name: 'qwen2.5:3b' }] }));
      return;
    }
    if (req.url === '/api/chat') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          message: { content: 'Let us deploy the SQLite build to production today.' },
        })
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const status = await checkOllamaStatus(baseUrl);
    assert.equal(status.running, true);
    assert.deepEqual(status.models, ['llama3.2:3b', 'qwen2.5:3b']);

    const ollamaRes = await postProcessWithLlm({
      mode: 'ollama',
      ollamaUrl: baseUrl,
      ollamaModel: 'llama3.2:3b',
      rawText: 'uh let us um deploy the sqlite build today',
      tone: 'formal',
      appProcess: 'Outlook.exe',
      dictionaryTerms: ['SQLite'],
      preserveMathAndCode: true,
    });
    assert.equal(ollamaRes.usedLlm, true);
    assert.equal(ollamaRes.provider, 'ollama:llama3.2:3b');
    assert.equal(ollamaRes.text, 'Let us deploy the SQLite build to production today.');

    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: 'Concise summary ready.' } }],
      }),
    });
    const byokRes = await postProcessWithLlm({
      mode: 'byok_llm',
      byokProvider: 'groq',
      byokSecret: 'gsk_test_123456',
      rawText: 'make this shorter',
      selectedText: 'A very long draft email body.',
      isCommand: true,
      fetchFn: mockFetch,
    });
    assert.equal(byokRes.usedLlm, true);
    assert.equal(byokRes.provider, 'byok:llama-3.3-70b-versatile');
    assert.equal(byokRes.text, 'Concise summary ready.');

    const offRes = await postProcessWithLlm({ mode: 'off', rawText: 'hello' });
    assert.equal(offRes.usedLlm, false);
    assert.equal(offRes.text, null);
  } finally {
    server.close();
  }
});

test('IdeWorkspaceIndex scans project files and symbols while ignoring node_modules cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vd-ide-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'node_modules', 'pkg'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'src', 'authService.ts'),
      'export function verifySessionToken() { return true; }\nexport class AuthController {}\n'
    );
    fs.writeFileSync(path.join(tmpDir, 'node_modules', 'pkg', 'ignoredFile.ts'), 'export function neverIndexed() {}\n');

    const indexed = indexWorkspaceFolder(tmpDir);
    assert.ok(indexed.files.includes('authService.ts'));
    assert.equal(indexed.files.includes('ignoredFile.ts'), false);
    assert.ok(indexed.symbols.includes('verifySessionToken'));
    assert.ok(indexed.symbols.includes('AuthController'));
    assert.equal(indexed.symbols.includes('neverIndexed'), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
