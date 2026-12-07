const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ALLOWED_PROVIDERS = new Set(['openai', 'deepgram', 'groq', 'gemini']);

/**
 * Stores BYOK API keys encrypted at rest using Electron safeStorage (Windows DPAPI)
 * when running in Electron, or per-installation AES-256-GCM key file in standalone Node mode.
 * Never exposes plaintext secrets back to renderer status calls.
 */
class ByokCredentialStore {
  constructor(baseDir, safeStorage = null) {
    this.vaultDir = path.join(baseDir, 'credentials_vault');
    fs.mkdirSync(this.vaultDir, { recursive: true });
    this.keyPath = path.join(this.vaultDir, 'vault_master.bin');
    this.safeStorage = safeStorage;
  }

  _fileFor(provider) {
    if (!ALLOWED_PROVIDERS.has(provider)) {
      throw new Error(`Unsupported BYOK provider: ${provider}`);
    }
    return path.join(this.vaultDir, `byok_${provider}.enc`);
  }

  _getFallbackKey() {
    if (fs.existsSync(this.keyPath)) {
      const buf = fs.readFileSync(this.keyPath);
      if (buf.length === 32) return buf;
    }
    const key = crypto.randomBytes(32);
    fs.writeFileSync(this.keyPath, key, { mode: 0o600 });
    return key;
  }

  _encryptFallback(plainText) {
    const key = this._getFallbackKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, enc]).toString('base64');
  }

  _decryptFallback(cipherB64) {
    const raw = Buffer.from(cipherB64, 'base64');
    if (raw.length < 28) throw new Error('Corrupt encrypted credential payload.');
    const key = this._getFallbackKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  }

  setKey(provider, apiKey) {
    const clean = String(apiKey || '').trim();
    if (clean.length < 8) throw new Error('API key must be at least 8 characters.');
    const file = this._fileFor(provider);
    let backend = 'windows-vault-aes256';
    let encoded;
    if (this.safeStorage && this.safeStorage.isEncryptionAvailable()) {
      encoded = `safe:${this.safeStorage.encryptString(clean).toString('base64')}`;
      backend = 'windows-credential-dpapi';
    } else {
      encoded = `aes:${this._encryptFallback(clean)}`;
    }
    const payload = JSON.stringify({
      provider,
      backend,
      last4: clean.slice(-4),
      cipher: encoded,
      updatedAt: new Date().toISOString(),
    });
    fs.writeFileSync(file, payload, { mode: 0o600 });
    return { stored: true, last4: clean.slice(-4), backend };
  }

  getStatus(provider) {
    const file = this._fileFor(provider);
    if (!fs.existsSync(file)) {
      return { stored: false, last4: '', backend: 'windows-credential-dpapi' };
    }
    const meta = JSON.parse(fs.readFileSync(file, 'utf8'));
    return {
      stored: true,
      last4: meta.last4 || '****',
      backend: meta.backend || 'windows-credential-dpapi',
    };
  }

  getSecret(provider) {
    const file = this._fileFor(provider);
    if (!fs.existsSync(file)) return null;
    const meta = JSON.parse(fs.readFileSync(file, 'utf8'));
    const cipher = String(meta.cipher || '');
    if (cipher.startsWith('safe:') && this.safeStorage?.isEncryptionAvailable()) {
      return this.safeStorage.decryptString(Buffer.from(cipher.slice(5), 'base64'));
    }
    if (cipher.startsWith('aes:')) {
      return this._decryptFallback(cipher.slice(4));
    }
    return null;
  }

  clearKey(provider) {
    const file = this._fileFor(provider);
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
    return { cleared: true };
  }
}

async function transcribeByokDirect({ secretKey, provider, audioBuffer, mimeType = 'audio/webm', language = 'en' }) {
  if (!secretKey) {
    throw new Error(`Missing BYOK API key for ${provider}.`);
  }

  if (provider === 'deepgram') {
    const res = await fetch(
      `https://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&language=${encodeURIComponent(language)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Token ${secretKey}`,
          'Content-Type': mimeType,
        },
        signal: AbortSignal.timeout(30_000),
        body: audioBuffer,
      }
    );
    if (!res.ok) throw new Error(`Deepgram STT failed (${res.status}).`);
    const data = await res.json();
    return (data?.results?.channels?.[0]?.alternatives?.[0]?.transcript || '').trim();
  }

  const endpoint =
    provider === 'groq'
      ? 'https://api.groq.com/openai/v1/audio/transcriptions'
      : 'https://api.openai.com/v1/audio/transcriptions';
  const model = provider === 'groq' ? 'whisper-large-v3-turbo' : 'whisper-1';

  const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('ogg') ? 'ogg' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: mimeType }), `dictation.${ext}`);
  form.append('model', model);
  form.append('temperature', '0');
  if (language) form.append('language', language);

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secretKey}` },
    signal: AbortSignal.timeout(30_000),
    body: form,
  });
  if (!res.ok) throw new Error(`${provider} STT failed (${res.status}).`);
  const data = await res.json();
  return String(data?.text || '').trim();
}

module.exports = { ByokCredentialStore, transcribeByokDirect };
