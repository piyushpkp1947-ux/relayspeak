const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

class LocalRecoveryStore {
  constructor(baseDir) {
    this.clipsDir = path.join(baseDir, 'recovery_clips');
    this.keyPath = path.join(baseDir, 'recovery_key.bin');
    fs.mkdirSync(this.clipsDir, { recursive: true });
    this.masterKey = this._loadOrCreateKey();
    this.db = new DatabaseSync(path.join(baseDir, 'local.db'));
    this.db.exec(`
      create table if not exists audio_recovery_clips (
        entry_id text primary key,
        file_path text not null,
        mime_type text not null default 'audio/webm',
        byte_length integer not null default 0,
        duration_ms integer not null default 0,
        status text not null default 'pending',
        created_at text not null
      );
    `);
    this._ensureColumn('mime_type', "text not null default 'audio/webm'");
    this._ensureColumn('byte_length', 'integer not null default 0');
    this._ensureColumn('status', "text not null default 'pending'");
  }

  _ensureColumn(colName, colDef) {
    const cols = this.db.prepare('pragma table_info(audio_recovery_clips)').all();
    if (!cols.some((c) => c.name === colName)) {
      this.db.exec(`alter table audio_recovery_clips add column ${colName} ${colDef};`);
    }
  }

  _loadOrCreateKey() {
    if (fs.existsSync(this.keyPath)) {
      const existing = fs.readFileSync(this.keyPath);
      if (existing.length === 32) return existing;
    }
    const key = crypto.randomBytes(32);
    fs.writeFileSync(this.keyPath, key, { mode: 0o600 });
    return key;
  }

  _encrypt(plainBuffer) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, iv);
    const ciphertext = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, tag, ciphertext]);
  }

  _decrypt(payloadBuffer) {
    if (payloadBuffer.length < 28) {
      throw new Error('Corrupt encrypted audio clip buffer.');
    }
    const iv = payloadBuffer.subarray(0, 12);
    const tag = payloadBuffer.subarray(12, 28);
    const ciphertext = payloadBuffer.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.masterKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  }

  saveClip(entryId, buffer, durationMs = 0, mimeType = 'audio/webm') {
    const safeId = String(entryId || '').replace(/[^a-zA-Z0-9_-]/g, '') || `clip_${Date.now()}`;
    const plain = Buffer.from(buffer);
    const encryptedPayload = this._encrypt(plain);
    const filePath = path.join(this.clipsDir, `${safeId}.audio.enc`);
    fs.writeFileSync(filePath, encryptedPayload, { mode: 0o600 });
    const stmt = this.db.prepare(
      `insert into audio_recovery_clips (entry_id, file_path, mime_type, byte_length, duration_ms, status, created_at)
       values (?, ?, ?, ?, ?, 'pending', ?)
       on conflict(entry_id) do update set
         file_path=excluded.file_path,
         mime_type=excluded.mime_type,
         byte_length=excluded.byte_length,
         duration_ms=excluded.duration_ms,
         status='pending'`
    );
    stmt.run(safeId, filePath, mimeType, plain.length, durationMs, new Date().toISOString());
    return { path: filePath, encrypted: true, byteLength: plain.length };
  }

  readClip(entryId) {
    const safeId = entryId.replace(/[^a-zA-Z0-9_-]/g, '');
    const row = this.db
      .prepare('select entry_id, file_path, mime_type, byte_length, duration_ms, status from audio_recovery_clips where entry_id = ?')
      .get(safeId);
    if (!row || !row.file_path || !fs.existsSync(row.file_path)) {
      return null;
    }
    const decrypted = this._decrypt(fs.readFileSync(row.file_path));
    return {
      entryId: row.entry_id,
      mimeType: row.mime_type,
      durationMs: row.duration_ms,
      buffer: decrypted,
    };
  }

  markRecovered(entryId) {
    const safeId = entryId.replace(/[^a-zA-Z0-9_-]/g, '');
    this.db
      .prepare("update audio_recovery_clips set status = 'recovered' where entry_id = ?")
      .run(safeId);
  }

  deleteClip(entryId) {
    const safeId = entryId.replace(/[^a-zA-Z0-9_-]/g, '');
    const row = this.db
      .prepare('select file_path from audio_recovery_clips where entry_id = ?')
      .get(safeId);
    if (row && row.file_path && fs.existsSync(row.file_path)) {
      fs.unlinkSync(row.file_path);
    }
    this.db.prepare('delete from audio_recovery_clips where entry_id = ?').run(safeId);
  }

  listPendingClips() {
    return this.db
      .prepare(
        "select entry_id, file_path, mime_type, byte_length, duration_ms, status, created_at from audio_recovery_clips where status = 'pending' order by created_at desc"
      )
      .all();
  }

  close() {
    this.db.close();
  }
}

module.exports = { LocalRecoveryStore };
