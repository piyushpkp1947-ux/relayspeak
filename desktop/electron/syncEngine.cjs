const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const KDF_ITERATIONS = 100_000;
const SYNC_BUNDLE_FILENAME = 'relayspeak-sync.rpack.enc';

/**
 * Encrypts a JSON-serializable workspace or team bundle using PBKDF2-SHA256 + AES-256-GCM.
 * Appends the 16-byte GCM auth tag at the end of ciphertext so Web Crypto (crypto.subtle)
 * in mobile PWA companions (iOS/Android Safari) can decrypt and re-encrypt identically.
 */
function encryptSyncBundle(payload, passphrase) {
  const pass = String(passphrase || '');
  if (pass.length < 6) {
    throw new Error('Sync passphrase must be at least 6 characters.');
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.pbkdf2Sync(pass, salt, KDF_ITERATIONS, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const ciphertext = cipher.update(plaintext);
  const final = cipher.final();
  const tag = cipher.getAuthTag();
  const ctWithTag = Buffer.concat([ciphertext, final, tag]);

  return JSON.stringify({
    app: 'relayspeak',
    version: 1,
    kdf: 'pbkdf2-sha256',
    iterations: KDF_ITERATIONS,
    saltB64: salt.toString('base64'),
    ivB64: iv.toString('base64'),
    ctWithTagB64: ctWithTag.toString('base64'),
  });
}

function safeJsonParse(rawText) {
  return JSON.parse(rawText, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined;
    return value;
  });
}

function decryptSyncBundle(envelopeRaw, passphrase) {
  const envelope = typeof envelopeRaw === 'string' ? safeJsonParse(envelopeRaw) : envelopeRaw;
  if (!envelope || envelope.app !== 'relayspeak' || envelope.version !== 1) {
    throw new Error('Unrecognized RelaySpeak encrypted sync bundle.');
  }
  const salt = Buffer.from(envelope.saltB64, 'base64');
  const iv = Buffer.from(envelope.ivB64, 'base64');
  const ctWithTag = Buffer.from(envelope.ctWithTagB64, 'base64');
  if (ctWithTag.length < 16) {
    throw new Error('Corrupt encrypted sync bundle.');
  }
  const ciphertext = ctWithTag.subarray(0, ctWithTag.length - 16);
  const tag = ctWithTag.subarray(ctWithTag.length - 16);
  const key = crypto.pbkdf2Sync(
    String(passphrase || ''),
    salt,
    Number(envelope.iterations || KDF_ITERATIONS),
    32,
    'sha256'
  );
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return safeJsonParse(plain);
}

function itemTimestamp(item) {
  const raw = item?.updatedAt || item?.createdAt || '1970-01-01T00:00:00.000Z';
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

function mergeCollections(localItems = [], remoteItems = [], tombstones = {}) {
  const map = new Map();
  for (const item of [...localItems, ...remoteItems]) {
    if (!item || !item.id) continue;
    const deletedAt = tombstones[item.id] ? Date.parse(tombstones[item.id]) : 0;
    const itemTime = itemTimestamp(item);
    if (deletedAt > itemTime) continue;
    const existing = map.get(item.id);
    if (!existing || itemTime >= itemTimestamp(existing)) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values()).sort((a, b) => itemTimestamp(b) - itemTimestamp(a));
}

function mergeTombstones(localT = {}, remoteT = {}) {
  const out = { ...(localT || {}) };
  for (const [id, ts] of Object.entries(remoteT || {})) {
    if (!out[id] || Date.parse(ts) > Date.parse(out[id])) {
      out[id] = ts;
    }
  }
  return out;
}

/**
 * Merges two local-first workspaces by record ID + LWW timestamp + deletion tombstones.
 */
function mergeWorkspacePayloads(localPayload, remotePayload, options = { syncHistory: true }) {
  const tombstones = mergeTombstones(localPayload?.tombstones, remotePayload?.tombstones);
  const merged = {
    ...localPayload,
    tombstones,
    dictionary: mergeCollections(localPayload?.dictionary, remotePayload?.dictionary, tombstones),
    snippets: mergeCollections(localPayload?.snippets, remotePayload?.snippets, tombstones),
    styles: mergeCollections(localPayload?.styles, remotePayload?.styles, tombstones),
    scratchpad: mergeCollections(localPayload?.scratchpad, remotePayload?.scratchpad, tombstones),
    history: options.syncHistory
      ? mergeCollections(localPayload?.history, remotePayload?.history, tombstones).slice(0, 500)
      : localPayload?.history || [],
    meetings: options.syncHistory
      ? mergeCollections(localPayload?.meetings, remotePayload?.meetings, tombstones)
      : localPayload?.meetings || [],
  };
  return merged;
}

/**
 * Zero-server E2EE cross-device & team sync manager supporting Shared Folders
 * (iCloud Drive, OneDrive, Dropbox, Google Drive, Syncthing, NAS) and WebDAV/HTTP.
 */
class SyncEngine {
  constructor(baseDir, safeStorage = null) {
    this.baseDir = baseDir;
    fs.mkdirSync(baseDir, { recursive: true });
    this.configPath = path.join(baseDir, 'sync_config.json');
    this.secretPath = path.join(baseDir, 'sync_secret.enc');
    this.safeStorage = safeStorage;
  }

  getConfig() {
    if (!fs.existsSync(this.configPath)) {
      return {
        mode: 'off',
        folderPath: '',
        endpointUrl: '',
        syncHistory: false,
        passphraseStored: false,
        lastSyncedAt: null,
        deviceId: `dev_${crypto.randomBytes(4).toString('hex')}`,
      };
    }
    return JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
  }

  _saveConfig(cfg) {
    fs.writeFileSync(this.configPath, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  }

  _savePassphrase(passphrase) {
    if (!passphrase) return;
    if (passphrase.length < 6) {
      throw new Error('Sync passphrase must be at least 6 characters.');
    }
    if (this.safeStorage && this.safeStorage.isEncryptionAvailable()) {
      const sealed = `safe:${this.safeStorage.encryptString(passphrase).toString('base64')}`;
      fs.writeFileSync(this.secretPath, sealed, { mode: 0o600 });
    } else {
      fs.writeFileSync(this.secretPath, `b64:${Buffer.from(passphrase, 'utf8').toString('base64')}`, { mode: 0o600 });
    }
  }

  _readPassphrase() {
    if (!fs.existsSync(this.secretPath)) return null;
    const raw = fs.readFileSync(this.secretPath, 'utf8');
    if (raw.startsWith('safe:') && this.safeStorage?.isEncryptionAvailable()) {
      return this.safeStorage.decryptString(Buffer.from(raw.slice(5), 'base64'));
    }
    if (raw.startsWith('b64:')) {
      return Buffer.from(raw.slice(4), 'base64').toString('utf8');
    }
    return null;
  }

  configure(patch = {}) {
    const cur = this.getConfig();
    if (patch.passphrase) {
      this._savePassphrase(patch.passphrase);
    }
    const next = {
      ...cur,
      mode: patch.mode ?? cur.mode,
      folderPath: patch.folderPath ?? cur.folderPath,
      endpointUrl: patch.endpointUrl ?? cur.endpointUrl,
      syncHistory: patch.syncHistory ?? cur.syncHistory,
      passphraseStored: fs.existsSync(this.secretPath),
    };
    this._saveConfig(next);
    return next;
  }

  async syncNow(localPayload, passphraseOverride = null) {
    const cfg = this.getConfig();
    if (cfg.mode === 'off') {
      throw new Error('Enable Shared Folder or WebDAV Sync first.');
    }
    const passphrase = passphraseOverride || this._readPassphrase();
    if (!passphrase) {
      throw new Error('Set an encryption passphrase before syncing.');
    }

    let remotePayload = null;
    if (cfg.mode === 'folder') {
      if (!cfg.folderPath) throw new Error('Select a sync folder (e.g. OneDrive, iCloud Drive, Dropbox, Syncthing).');
      fs.mkdirSync(cfg.folderPath, { recursive: true });
      const bundleFile = path.join(cfg.folderPath, SYNC_BUNDLE_FILENAME);
      if (fs.existsSync(bundleFile)) {
        const raw = fs.readFileSync(bundleFile, 'utf8');
        remotePayload = decryptSyncBundle(raw, passphrase);
      }
      const merged = remotePayload
        ? mergeWorkspacePayloads(localPayload, remotePayload, { syncHistory: cfg.syncHistory })
        : localPayload;
      const toWrite = {
        ...merged,
        settings: undefined,
        exportedAt: new Date().toISOString(),
        deviceId: cfg.deviceId,
      };
      fs.writeFileSync(bundleFile, encryptSyncBundle(toWrite, passphrase), { mode: 0o600 });
      cfg.lastSyncedAt = new Date().toISOString();
      this._saveConfig(cfg);
      return { merged, config: cfg, bundleFile };
    }

    if (cfg.mode === 'webdav') {
      if (!cfg.endpointUrl || !/^https?:\/\//i.test(cfg.endpointUrl)) {
        throw new Error('Enter a valid HTTP/HTTPS WebDAV sync file URL.');
      }
      const getRes = await fetch(cfg.endpointUrl, { method: 'GET', signal: AbortSignal.timeout(15_000) });
      if (getRes.ok) {
        const text = await getRes.text();
        if (text.trim()) {
          remotePayload = decryptSyncBundle(text, passphrase);
        }
      } else if (getRes.status !== 404) {
        throw new Error(`WebDAV read failed with HTTP ${getRes.status}`);
      }
      const merged = remotePayload
        ? mergeWorkspacePayloads(localPayload, remotePayload, { syncHistory: cfg.syncHistory })
        : localPayload;
      const encrypted = encryptSyncBundle(
        {
          ...merged,
          settings: undefined,
          exportedAt: new Date().toISOString(),
          deviceId: cfg.deviceId,
        },
        passphrase
      );
      const putRes = await fetch(cfg.endpointUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15_000),
        body: encrypted,
      });
      if (!putRes.ok) {
        throw new Error(`WebDAV upload failed with HTTP ${putRes.status}`);
      }
      cfg.lastSyncedAt = new Date().toISOString();
      this._saveConfig(cfg);
      return { merged, config: cfg };
    }

    throw new Error(`Unsupported sync mode: ${cfg.mode}`);
  }

  buildTeamPack(localPayload, passphrase = '') {
    const teamData = {
      type: 'relayspeak-team-pack',
      version: 1,
      exportedAt: new Date().toISOString(),
      dictionary: localPayload.dictionary || [],
      snippets: localPayload.snippets || [],
      styles: localPayload.styles || [],
    };
    return passphrase.trim()
      ? encryptSyncBundle(teamData, passphrase.trim())
      : JSON.stringify(teamData, null, 2);
  }

  parseTeamPack(rawText, passphrase = '') {
    const parsed = safeJsonParse(rawText);
    if (parsed.kdf === 'pbkdf2-sha256') {
      if (!passphrase.trim()) {
        throw new Error('Passphrase required to unlock encrypted team pack.');
      }
      return decryptSyncBundle(parsed, passphrase.trim());
    }
    if (parsed.type !== 'relayspeak-team-pack') {
      throw new Error('Invalid RelaySpeak team pack file.');
    }
    return parsed;
  }
}

module.exports = {
  SyncEngine,
  SYNC_BUNDLE_FILENAME,
  encryptSyncBundle,
  decryptSyncBundle,
  mergeWorkspacePayloads,
};
