(() => {
  const STATE_KEY = 'relayspeak_mobile_companion_v1';
  const BYOK_KEY = 'relayspeak_mobile_byok_v1';
  const KDF_ITERATIONS = 100000;

  let workspace = {
    dictionary: [],
    snippets: [],
    styles: [],
    scratchpad: [],
    history: [],
    tombstones: {},
  };

  try {
    const saved = localStorage.getItem(STATE_KEY);
    if (saved) workspace = { ...workspace, ...JSON.parse(saved) };
  } catch {
    // ignore storage errors
  }

  const outputEl = document.getElementById('dictation-output');
  const micBtn = document.getElementById('btn-mic');
  const copyBtn = document.getElementById('btn-copy');
  const cleanBtn = document.getElementById('btn-clean');
  const micStateEl = document.getElementById('mic-state');
  const dictCountEl = document.getElementById('dict-count');
  const passEl = document.getElementById('sync-passphrase');
  const importInput = document.getElementById('import-bundle-file');
  const exportBtn = document.getElementById('btn-export-bundle');
  const syncStatusEl = document.getElementById('sync-status');
  const byokInput = document.getElementById('mobile-byok-key');
  const byokBtn = document.getElementById('btn-save-byok');

  function updateCounts() {
    dictCountEl.textContent = `${workspace.dictionary.length} dictionary rules · ${workspace.snippets.length} snippets loaded`;
  }

  function showStatus(msg) {
    syncStatusEl.hidden = false;
    syncStatusEl.textContent = msg;
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function bytesToB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  async function deriveAesKey(passphrase, salt, iterations, usages) {
    const baseKey = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      usages
    );
  }

  async function decryptEnvelope(envelopeRaw, passphrase) {
    const env = JSON.parse(envelopeRaw);
    if (!env || env.app !== 'relayspeak' || env.version !== 1) {
      throw new Error('Unrecognized RelaySpeak encrypted sync bundle.');
    }
    const salt = b64ToBytes(env.saltB64);
    const iv = b64ToBytes(env.ivB64);
    const ctWithTag = b64ToBytes(env.ctWithTagB64);
    const key = await deriveAesKey(passphrase, salt, env.iterations || KDF_ITERATIONS, ['decrypt']);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ctWithTag);
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }

  async function encryptEnvelope(payload, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt, KDF_ITERATIONS, ['encrypt']);
    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    return JSON.stringify({
      app: 'relayspeak',
      version: 1,
      kdf: 'pbkdf2-sha256',
      iterations: KDF_ITERATIONS,
      saltB64: bytesToB64(salt),
      ivB64: bytesToB64(iv),
      ctWithTagB64: bytesToB64(new Uint8Array(cipherBuf)),
    });
  }

  function applyLocalCleanup(raw) {
    let text = String(raw || '').trim();
    text = text.replace(/\b(um|uh|erm|like you know)\b,?\s*/gi, '');
    for (const snip of workspace.snippets || []) {
      const trig = String(snip.triggerPhrase || '').trim().toLowerCase();
      if (trig && text.toLowerCase() === trig) {
        return snip.expansionText;
      }
    }
    for (const d of workspace.dictionary || []) {
      if (!d.term) continue;
      const esc = d.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text.replace(new RegExp(`\\b${esc}\\b`, 'gi'), d.term);
    }
    if (text && /^[a-z]/.test(text)) {
      text = text[0].toUpperCase() + text.slice(1);
    }
    return text.replace(/\s{2,}/g, ' ').trim();
  }

  let recognition = null;
  let listening = false;
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  micBtn.addEventListener('click', () => {
    if (!SpeechRec) {
      micStateEl.textContent = 'Use OS dictation keyboard on unsupported browsers';
      return;
    }
    if (listening && recognition) {
      recognition.stop();
      listening = false;
      micBtn.textContent = 'Start Voice Capture';
      micStateEl.textContent = 'Stopped';
      return;
    }
    recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (evt) => {
      let combined = '';
      for (let i = 0; i < evt.results.length; i++) {
        combined += evt.results[i][0].transcript + ' ';
      }
      outputEl.value = applyLocalCleanup(combined);
    };
    recognition.onerror = () => {
      listening = false;
      micBtn.textContent = 'Start Voice Capture';
      micStateEl.textContent = 'Mic error or denied';
    };
    recognition.onend = () => {
      listening = false;
      micBtn.textContent = 'Start Voice Capture';
      micStateEl.textContent = 'Ready';
    };
    recognition.start();
    listening = true;
    micBtn.textContent = 'Stop Capture';
    micStateEl.textContent = 'Listening...';
  });

  cleanBtn.addEventListener('click', () => {
    outputEl.value = applyLocalCleanup(outputEl.value);
    micStateEl.textContent = 'Cleaned locally';
  });

  copyBtn.addEventListener('click', async () => {
    if (!outputEl.value.trim()) return;
    await navigator.clipboard.writeText(outputEl.value);
    micStateEl.textContent = 'Copied to clipboard';
  });

  importInput.addEventListener('change', async (evt) => {
    const file = evt.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      let imported;
      if (parsed.kdf === 'pbkdf2-sha256') {
        const pass = passEl.value.trim();
        if (!pass) throw new Error('Enter your sync passphrase first.');
        imported = await decryptEnvelope(text, pass);
      } else {
        imported = parsed;
      }
      workspace = {
        ...workspace,
        dictionary: imported.dictionary || workspace.dictionary,
        snippets: imported.snippets || workspace.snippets,
        styles: imported.styles || workspace.styles,
        scratchpad: imported.scratchpad || workspace.scratchpad,
      };
      localStorage.setItem(STATE_KEY, JSON.stringify(workspace));
      updateCounts();
      showStatus(`Synced ${workspace.dictionary.length} dictionary terms & ${workspace.snippets.length} snippets from ${file.name}.`);
    } catch (err) {
      showStatus(`Import error: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  exportBtn.addEventListener('click', async () => {
    try {
      const pass = passEl.value.trim();
      if (pass.length < 6) throw new Error('Enter a passphrase (min 6 chars) to export.');
      const encrypted = await encryptEnvelope(
        { ...workspace, exportedAt: new Date().toISOString(), deviceId: 'mobile_pwa' },
        pass
      );
      const blob = new Blob([encrypted], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'relayspeak-sync.rpack.enc';
      a.click();
      URL.revokeObjectURL(url);
      showStatus('Exported relayspeak-sync.rpack.enc for iCloud / OneDrive / desktop merge.');
    } catch (err) {
      showStatus(`Export error: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  byokBtn.addEventListener('click', () => {
    const key = byokInput.value.trim();
    if (!key) {
      localStorage.removeItem(BYOK_KEY);
      micStateEl.textContent = 'Removed mobile BYOK key';
      return;
    }
    localStorage.setItem(BYOK_KEY, key);
    byokInput.value = '';
    micStateEl.textContent = 'Saved mobile BYOK key locally';
  });

  updateCounts();
})();
