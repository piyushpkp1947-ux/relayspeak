const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  clipboard,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  nativeImage,
  safeStorage,
  screen,
  session,
  systemPreferences,
} = require('electron');
const { ByokCredentialStore, transcribeByokDirect } = require('./credentialStore.cjs');
const { LocalRecoveryStore } = require('./localRecoveryStore.cjs');
const { LocalStateStore } = require('./localStateStore.cjs');
const { LocalWhisperRunner } = require('./localWhisperRunner.cjs');
const { checkOllamaStatus, postProcessWithLlm } = require('./llmPostProcessor.cjs');
const { indexWorkspaceFolder } = require('./ideWorkspaceIndex.cjs');
const { SyncEngine, mergeWorkspacePayloads } = require('./syncEngine.cjs');
const { WasapiMeetingBridge, extractLearnedDictionaryTerms } = require('./wasapiBridge.cjs');
const { Win32InputHook } = require('./win32InputHook.cjs');
const {
  captureSelection,
  getForegroundWindowInfo,
  insertTextIntoActiveWindow,
} = require('./win32Bridge.cjs');

let mainWindow = null;
let overlayWindow = null;
let tray = null;
let stateStore = null;
let recoveryStore = null;
let credentialStore = null;
let localWhisperRunner = null;
let syncEngine = null;
let wasapiBridge = null;
let win32InputHook = null;
let idleOverlayTimer = null;
let autoLearnWatcherTimer = null;

let currentDock = 'bottom-center';
let suspendOverlayWhenIdle = false;
let autoLearnEnabled = true;
let lastInsertedTranscript = '';
let lastObservedClipboard = '';

const DEV_URL = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
const IS_DEV = !app.isPackaged;
const OVERLAY_WIDTH = 320;
const OVERLAY_HEIGHT = 74;
const OVERLAY_IDLE_SUSPEND_MS = 15_000;
const AUTO_LEARN_POLL_MS = 6_000;

// Keep background Chromium renderer memory footprint bounded (<120MB idle target)
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=96');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function computeOverlayBounds(dock) {
  const { workArea } = screen.getPrimaryDisplay();
  const pad = 16;
  const centerX = Math.round(workArea.x + (workArea.width - OVERLAY_WIDTH) / 2);
  const rightX = workArea.x + workArea.width - OVERLAY_WIDTH - pad;
  const leftX = workArea.x + pad;
  const bottomY = workArea.y + workArea.height - OVERLAY_HEIGHT - pad;
  const topY = workArea.y + pad;

  switch (dock) {
    case 'bottom-left':
      return { x: leftX, y: bottomY };
    case 'bottom-right':
      return { x: rightX, y: bottomY };
    case 'top-left':
      return { x: leftX, y: topY };
    case 'top-center':
      return { x: centerX, y: topY };
    case 'top-right':
      return { x: rightX, y: topY };
    case 'tray-hidden':
    case 'bottom-center':
    default:
      return { x: centerX, y: bottomY };
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 390,
    minHeight: 620,
    title: 'RelaySpeak',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  if (IS_DEV) {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowed = IS_DEV ? targetUrl.startsWith(DEV_URL) : targetUrl.startsWith('file://');
    if (!allowed) event.preventDefault();
  });

  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

function scheduleOverlaySuspension() {
  if (idleOverlayTimer) {
    clearTimeout(idleOverlayTimer);
    idleOverlayTimer = null;
  }
  if (currentDock !== 'tray-hidden') return;
  idleOverlayTimer = setTimeout(() => {
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.destroy();
      overlayWindow = null;
    }
  }, OVERLAY_IDLE_SUSPEND_MS);
}

function ensureOverlayWindow(showNow = true) {
  const { x, y } = computeOverlayBounds(currentDock);
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.setPosition(x, y);
    if (showNow && currentDock !== 'tray-hidden') overlayWindow.showInactive();
    return overlayWindow;
  }

  overlayWindow = new BrowserWindow({
    width: OVERLAY_WIDTH,
    height: OVERLAY_HEIGHT,
    x,
    y,
    show: showNow && currentDock !== 'tray-hidden',
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    thickFrame: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    focusable: false,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  overlayWindow.setAlwaysOnTop(true, 'floating');
  overlayWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  overlayWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowed = IS_DEV ? targetUrl.startsWith(DEV_URL) : targetUrl.startsWith('file://');
    if (!allowed) event.preventDefault();
  });

  if (IS_DEV) {
    overlayWindow.loadURL(`${DEV_URL}/overlay`);
  } else {
    overlayWindow.loadFile(path.join(__dirname, '../dist/index.html'), { hash: 'overlay' });
  }
  return overlayWindow;
}

function createTray() {
  const fs = require('node:fs');
  const relIcon = process.platform === 'win32' ? '../build/icon.ico' : '../build/icon.png';
  const rawPath = path.join(__dirname, relIcon);
  const unpackedPath = rawPath.replace('app.asar', 'app.asar.unpacked');
  const iconPath = fs.existsSync(unpackedPath) ? unpackedPath : rawPath;
  const icon = fs.existsSync(iconPath)
    ? (process.platform === 'win32'
        ? nativeImage.createFromPath(iconPath)
        : nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }))
    : nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip('RelaySpeak — Private Local-First Dictation');
  const menu = Menu.buildFromTemplate([
    { label: 'Open Workspace', click: () => mainWindow?.show() },
    { label: 'Scratchpad', click: () => { mainWindow?.show(); mainWindow?.webContents.send('nav:route', 'scratchpad'); } },
    { label: 'Start Meeting Notetaker', click: () => { mainWindow?.show(); mainWindow?.webContents.send('nav:route', 'notetaker'); } },
    { label: 'Shortcuts & Settings', click: () => { mainWindow?.show(); mainWindow?.webContents.send('nav:route', 'settings-general'); } },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
  tray.on('click', () => mainWindow?.show());
}

function toElectronAccelerator(combo) {
  return combo
    .replace(/\bCtrl\b/gi, 'Control')
    .replace(/\bWin\b/gi, 'Super');
}

function registerAppHotkeys(combos) {
  globalShortcut.unregisterAll();
  const conflicts = [];
  const pushToTalkCombo = combos.pushToTalk || 'F8';

  if (process.platform === 'win32') {
    // Route push-to-talk hold/release combos (F8, Mouse4/5, Ctrl+Win) through Win32 VK watcher
    win32InputHook?.start(pushToTalkCombo);
  }

  const commandCombo =
    combos.command && !/^(Ctrl|Control|Win|Super|Alt|Shift|\+|\s)+$/i.test(combos.command)
      ? combos.command
      : 'Ctrl+Shift+K';

  const bindings = [
    ...(process.platform !== 'win32' && !/Mouse[345]/i.test(pushToTalkCombo) ? [['pushToTalk', pushToTalkCombo]] : []),
    ['handsFree', combos.handsFree || 'F9'],
    ['command', commandCombo],
    ['scratchpad', combos.scratchpad || 'Ctrl+Shift+Space'],
  ];

  for (const [name, combo] of bindings) {
    if (/Mouse[345]/i.test(combo)) continue;
    try {
      const ok = globalShortcut.register(toElectronAccelerator(combo), () => {
        if (name === 'scratchpad') {
          mainWindow?.show();
          mainWindow?.webContents.send('nav:route', 'scratchpad');
        } else {
          const ov = ensureOverlayWindow(true);
          ov.showInactive();
          ov.webContents.send('hotkey:native-hook', { action: name, state: 'toggle', combo });
          mainWindow?.webContents.send('hotkey:native-hook', { action: name, state: 'toggle', combo });
        }
      });
      if (!ok) conflicts.push({ name, combo });
    } catch {
      conflicts.push({ name, combo });
    }
  }
  // Always register CommandOrControl+Space as a reliable fallback on laptops where F8/F9 are media keys
  try {
    globalShortcut.register('CommandOrControl+Space', () => {
      const ov = ensureOverlayWindow(true);
      ov.showInactive();
      ov.webContents.send('hotkey:native-hook', { action: 'handsFree', state: 'toggle', combo: 'Ctrl+Space' });
      mainWindow?.webContents.send('hotkey:native-hook', { action: 'handsFree', state: 'toggle', combo: 'Ctrl+Space' });
    });
  } catch {
    // Ignore if already claimed by another app
  }
  return { ok: conflicts.length === 0, conflicts };
}

function startPostPasteAutoLearnWatcher() {
  if (autoLearnWatcherTimer) clearInterval(autoLearnWatcherTimer);
  autoLearnWatcherTimer = setInterval(() => {
    if (!autoLearnEnabled || !lastInsertedTranscript) return;
    try {
      const currentClip = clipboard.readText().trim();
      if (!currentClip || currentClip === lastObservedClipboard || currentClip === lastInsertedTranscript.trim()) {
        return;
      }
      lastObservedClipboard = currentClip;
      const terms = extractLearnedDictionaryTerms(lastInsertedTranscript, currentClip);
      if (terms.length > 0) {
        mainWindow?.webContents.send('dictionary:auto-learned', terms);
      }
    } catch {
      // ignore clipboard read contention
    }
  }, AUTO_LEARN_POLL_MS);
}

function configureWasapiLoopbackMediaHandler() {
  session.defaultSession.setDisplayMediaRequestHandler(
    async (_request, callback) => {
      try {
        const sources = await desktopCapturer.getSources({ types: ['screen'] });
        if (sources.length > 0) {
          callback({ video: sources[0], audio: 'loopback' });
          return;
        }
      } catch {
        // fallback when screen capture unavailable
      }
      callback({});
    },
    { useSystemPicker: false }
  );
}

function registerIpcHandlers() {
  ipcMain.handle('state:bootstrap', () => stateStore?.loadPayload() ?? null);
  ipcMain.handle('state:save', (_evt, payload) => {
    if (payload?.settings) {
      currentDock = payload.settings.relayBarDock || currentDock;
      suspendOverlayWhenIdle = payload.settings.suspendOverlayWhenIdle ?? false;
      autoLearnEnabled = payload.settings.autoLearnDictionary ?? true;
    }
    return stateStore ? stateStore.savePayload(payload) : { ok: false };
  });

  ipcMain.handle('hotkey:register', (_evt, combos) => registerAppHotkeys(combos || {}));

  // Strict opt-in login item control: only changed when explicitly requested by user toggle
  ipcMain.handle('os:set-launch-at-login', (_evt, enabled) => {
    const flag = Boolean(enabled);
    app.setLoginItemSettings({ openAtLogin: flag });
    return { enabled: app.getLoginItemSettings().openAtLogin, autoReinjected: false };
  });

  ipcMain.handle('os:get-launch-at-login', () => ({
    enabled: app.getLoginItemSettings().openAtLogin,
  }));

  ipcMain.handle('audio:check-permission', () => {
    const status =
      process.platform === 'win32'
        ? systemPreferences.getMediaAccessStatus('microphone')
        : 'granted';
    return { granted: status !== 'denied', status };
  });

  ipcMain.handle('audio:save-recovery', (_evt, payload) => {
    if (!recoveryStore) return { path: '', encrypted: false };
    return recoveryStore.saveClip(
      payload.entryId,
      payload.buffer,
      payload.durationMs,
      payload.mimeType
    );
  });

  ipcMain.handle('audio:list-recovery', () =>
    recoveryStore ? recoveryStore.listPendingClips() : []
  );

  ipcMain.handle('audio:retry-recovery', async (_evt, payload) => {
    if (!recoveryStore) return { ok: false, error: 'Recovery store unavailable.' };
    const clip = recoveryStore.readClip(payload.entryId);
    if (!clip) return { ok: false, error: 'Encrypted clip not found.' };
    recoveryStore.markRecovered(payload.entryId);
    return { ok: true, durationMs: clip.durationMs, mimeType: clip.mimeType };
  });

  ipcMain.handle('byok:get-status', (_evt, provider) =>
    credentialStore.getStatus(provider)
  );
  ipcMain.handle('byok:set-key', (_evt, payload) =>
    credentialStore.setKey(payload.provider, payload.apiKey)
  );
  ipcMain.handle('byok:clear-key', (_evt, provider) =>
    credentialStore.clearKey(provider)
  );
  ipcMain.handle('byok:transcribe', async (_evt, payload) => {
    if (!payload?.buffer) return { transcript: '' };
    const secretKey = credentialStore.getSecret(payload.provider);
    const transcript = await transcribeByokDirect({
      secretKey,
      provider: payload.provider,
      audioBuffer: Buffer.from(payload.buffer),
      mimeType: payload.mimeType,
      language: payload.language,
    });
    return { transcript };
  });

  ipcMain.handle('stt:local-status', () => localWhisperRunner.getStatus());
  ipcMain.handle('stt:download-runtime', async (_evt, modelId) => {
    try {
      const status = await localWhisperRunner.downloadRuntime(modelId, (progress) => {
        mainWindow?.webContents.send('stt:download-progress', progress);
      });
      return { ok: true, status };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Download failed';
      mainWindow?.webContents.send('stt:download-progress', {
        stage: 'error',
        percent: 0,
        message,
      });
      return { ok: false, status: localWhisperRunner.getStatus(), error: message };
    }
  });
  ipcMain.handle('stt:local-transcribe', (_evt, payload) => {
    const wavPath = typeof payload?.wavPath === 'string' ? path.resolve(payload.wavPath) : '';
    const tempRoot = path.resolve(os.tmpdir());
    const userRoot = path.resolve(app.getPath('userData'));
    const inAllowedRoot =
      wavPath.startsWith(`${tempRoot}${path.sep}`) || wavPath.startsWith(`${userRoot}${path.sep}`);
    if (!wavPath || !inAllowedRoot || path.extname(wavPath).toLowerCase() !== '.wav' || !fs.existsSync(wavPath)) {
      throw new Error('Invalid local WAV audio file path.');
    }
    return localWhisperRunner.transcribeFile(wavPath, payload?.modelId);
  });

  ipcMain.handle('stt:transcribe-wav-buffer', async (_evt, payload) => {
    const wavBuf = Buffer.from(payload?.wavBuffer || []);
    if (wavBuf.length < 128) {
      return { rawText: '', targetAppProcess: 'Active Window', isElevated: false, selectedText: '' };
    }
    const fg = await getForegroundWindowInfo();
    let selectedText = '';
    if (payload?.isCommand) {
      const sel = await captureSelection({ clipboard });
      selectedText = sel.selectedText || '';
    }

    const entryId = `live_${Date.now()}`;
    recoveryStore?.saveClip(entryId, wavBuf, Number(payload?.durationMs || 1500), 'audio/wav');

    const engine = payload?.sttEngine === 'byok_cloud' ? 'byok_cloud' : 'local_whisper';
    try {
      if (engine === 'byok_cloud') {
        const provider = payload?.byokProvider || 'openai';
        const secretKey = credentialStore.getSecret(provider);
        const rawText = await transcribeByokDirect({
          secretKey,
          provider,
          audioBuffer: wavBuf,
          mimeType: 'audio/wav',
          language: payload?.language || 'en',
        });
        recoveryStore?.markRecovered(entryId);
        return {
          rawText,
          targetAppProcess: fg.processName || 'Active Window',
          isElevated: Boolean(fg.isElevated),
          selectedText,
        };
      }

      const tmpWav = path.join(os.tmpdir(), `relayspeak-${Date.now()}.wav`);
      fs.writeFileSync(tmpWav, wavBuf);
      try {
        const rawText = await localWhisperRunner.transcribeFile(tmpWav, payload?.modelId || 'whisper-base.en');
        recoveryStore?.markRecovered(entryId);
        return {
          rawText,
          targetAppProcess: fg.processName || 'Active Window',
          isElevated: Boolean(fg.isElevated),
          selectedText,
        };
      } finally {
        try {
          if (fs.existsSync(tmpWav)) fs.rmSync(tmpWav, { force: true });
        } catch {
          // ignore temp cleanup errors
        }
      }
    } catch (err) {
      return {
        rawText: '',
        error: err instanceof Error ? err.message : 'Transcription failed',
        targetAppProcess: fg.processName || 'Active Window',
        isElevated: Boolean(fg.isElevated),
        selectedText,
      };
    }
  });

  ipcMain.handle('llm:ollama-status', (_evt, url) => checkOllamaStatus(url));
  ipcMain.handle('llm:post-process', (_evt, payload) => {
    const provider = payload?.byokProvider || 'openai';
    const secret = payload?.mode === 'byok_llm' ? credentialStore.getSecret(provider) : null;
    return postProcessWithLlm({ ...payload, byokSecret: secret });
  });

  // Explicit no-screenshot guarantee: Win32 bridge inspects foreground process name & UIPI flag only
  ipcMain.handle('os:get-foreground-app', () => getForegroundWindowInfo());
  ipcMain.handle('os:capture-selection', () => captureSelection({ clipboard }));
  ipcMain.handle('os:insert-text', async (_evt, payload) => {
    const result = await insertTextIntoActiveWindow({ clipboard, ...payload });
    if (payload?.text) {
      lastInsertedTranscript = String(payload.text);
      lastObservedClipboard = clipboard.readText().trim();
    }
    return result;
  });

  ipcMain.handle('os:detect-corrections', (_evt, payload) =>
    extractLearnedDictionaryTerms(payload?.insertedText, payload?.editedText)
  );

  ipcMain.handle('os:check-clipboard-corrections', (_evt, lastText) => {
    const clipNow = clipboard.readText().trim();
    const ref = lastText || lastInsertedTranscript;
    if (!clipNow || !ref || clipNow === ref.trim()) return [];
    return extractLearnedDictionaryTerms(ref, clipNow);
  });

  ipcMain.handle('wasapi:list-endpoints', () => wasapiBridge.listAudioEndpoints());
  ipcMain.handle('wasapi:start-meeting', (_evt, payload) =>
    wasapiBridge.startSession(payload?.meetingId, payload?.title)
  );
  ipcMain.handle('wasapi:finish-meeting', (_evt, payload) =>
    wasapiBridge.finishSession(payload?.meetingId, payload?.buffer)
  );

  ipcMain.handle('overlay:set-dock', (_evt, dock) => {
    currentDock = dock || 'bottom-center';
    if (overlayWindow && !overlayWindow.isDestroyed()) {
      if (currentDock === 'tray-hidden') {
        overlayWindow.hide();
      } else {
        const { x, y } = computeOverlayBounds(currentDock);
        overlayWindow.setPosition(x, y);
        overlayWindow.showInactive();
      }
    }
    return { dock: currentDock, hiddenWhenIdle: currentDock === 'tray-hidden' };
  });

  ipcMain.handle('overlay:set-state', (_evt, payload) => {
    const active = payload?.state && payload.state !== 'idle' && payload.state !== 'hidden';
    if (active) {
      if (idleOverlayTimer) {
        clearTimeout(idleOverlayTimer);
        idleOverlayTimer = null;
      }
      const ov = ensureOverlayWindow(true);
      ov.showInactive();
      ov.webContents.send('overlay:state', payload);
    } else {
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.webContents.send('overlay:state', payload);
        if (currentDock === 'tray-hidden') overlayWindow.hide();
      }
      scheduleOverlaySuspension();
    }
    return { ok: true };
  });

  ipcMain.handle('overlay:action', (_evt, action) => {
    const state = action === 'start' ? 'down' : action === 'stop' ? 'up' : 'cancel';
    mainWindow?.webContents.send('hotkey:native-hook', {
      action: 'handsFree',
      state,
      combo: 'Overlay',
    });
    return { ok: true };
  });

  ipcMain.handle('system:memory-metrics', () => {
    const metrics = app.getAppMetrics();
    const totalKb = metrics.reduce((acc, m) => acc + (m.memory?.workingSetSize || 0), 0);
    return {
      totalWorkingSetMb: Math.round(totalKb / 1024),
      overlaySuspended: !overlayWindow || overlayWindow.isDestroyed(),
    };
  });

  ipcMain.handle('sync:status', () => syncEngine.getConfig());
  ipcMain.handle('sync:configure', (_evt, patch) => syncEngine.configure(patch || {}));
  ipcMain.handle('sync:pick-folder', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose Shared Sync Folder (OneDrive, iCloud Drive, Dropbox, Syncthing)',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || !res.filePaths?.[0]) return { canceled: true };
    const cfg = syncEngine.configure({ folderPath: res.filePaths[0], mode: 'folder' });
    return { canceled: false, config: cfg };
  });

  ipcMain.handle('sync:run-now', async (_evt, localPayload) => {
    const payload = localPayload || stateStore?.loadPayload();
    if (!payload) throw new Error('Workspace state is not initialized.');
    const res = await syncEngine.syncNow(payload);
    stateStore?.savePayload(res.merged);
    return { ok: true, merged: res.merged, config: res.config };
  });

  ipcMain.handle('sync:export-team-pack', async (_evt, { localPayload, passphrase }) => {
    const encrypted = Boolean(String(passphrase || '').trim());
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Shared Dictionary, Snippets & Styles Pack',
      defaultPath: encrypted ? 'relayspeak-team-pack.rpack.enc' : 'relayspeak-team-pack.json',
      filters: [
        { name: 'RelaySpeak Pack', extensions: encrypted ? ['enc'] : ['json'] },
      ],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    const text = syncEngine.buildTeamPack(localPayload || stateStore?.loadPayload(), passphrase || '');
    fs.writeFileSync(res.filePath, text, { mode: 0o600 });
    return { canceled: false, filePath: res.filePath };
  });

  ipcMain.handle('sync:import-team-pack', async (_evt, { localPayload, passphrase }) => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Team Dictionary, Snippets & Styles Pack',
      properties: ['openFile'],
      filters: [{ name: 'RelaySpeak Pack', extensions: ['json', 'enc'] }],
    });
    if (res.canceled || !res.filePaths?.[0]) return { canceled: true };
    const raw = fs.readFileSync(res.filePaths[0], 'utf8');
    const pack = syncEngine.parseTeamPack(raw, passphrase || '');
    const merged = mergeWorkspacePayloads(
      localPayload || stateStore?.loadPayload(),
      { dictionary: pack.dictionary, snippets: pack.snippets, styles: pack.styles },
      { syncHistory: false }
    );
    stateStore?.savePayload(merged);
    return { canceled: false, merged };
  });

  ipcMain.handle('ide:pick-workspace', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose Coding Project Folder for @filename & Symbol Tagging',
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths?.[0]) return { canceled: true };
    const indexed = indexWorkspaceFolder(res.filePaths[0]);
    return { canceled: false, ...indexed };
  });

  ipcMain.handle('ide:refresh-index', (_evt, folderPath) => {
    if (!folderPath) return { rootPath: '', files: [], symbols: [], indexedAt: null };
    return indexWorkspaceFolder(folderPath);
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;
  app.setAsDefaultProtocolClient('relayspeak');
  const userDataDir = app.getPath('userData');
  stateStore = new LocalStateStore(userDataDir);
  recoveryStore = new LocalRecoveryStore(userDataDir);
  credentialStore = new ByokCredentialStore(userDataDir, safeStorage);
  localWhisperRunner = new LocalWhisperRunner(userDataDir);
  syncEngine = new SyncEngine(userDataDir, safeStorage);
  wasapiBridge = new WasapiMeetingBridge(userDataDir);
  win32InputHook = new Win32InputHook((evt) => {
    const ov = ensureOverlayWindow(currentDock !== 'tray-hidden');
    if (currentDock !== 'tray-hidden') ov.showInactive();
    ov.webContents.send('hotkey:native-hook', evt);
    mainWindow?.webContents.send('hotkey:native-hook', evt);
  });

  configureWasapiLoopbackMediaHandler();
  registerIpcHandlers();
  createMainWindow();
  // Start without spawning an idle overlay renderer until first wake when suspension is active
  if (currentDock !== 'tray-hidden') {
    ensureOverlayWindow(true);
  }
  createTray();
  const savedSettings = stateStore.loadPayload()?.settings || {};
  registerAppHotkeys({
    pushToTalk: savedSettings.pushToTalkKeys,
    handsFree: savedSettings.handsFreeKeys,
    command: savedSettings.commandModeKeys,
    scratchpad: savedSettings.scratchpadKeys,
  });
  startPostPasteAutoLearnWatcher();
});

app.on('will-quit', () => {
  if (idleOverlayTimer) clearTimeout(idleOverlayTimer);
  if (autoLearnWatcherTimer) clearInterval(autoLearnWatcherTimer);
  win32InputHook?.stop();
  stateStore?.close();
  globalShortcut.unregisterAll();
});
