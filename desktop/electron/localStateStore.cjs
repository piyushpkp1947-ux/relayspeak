const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

/**
 * Local-first SQLite workspace store (node:sqlite DatabaseSync).
 * Stores onboarding state, settings, dictation history, dictionary terms,
 * snippets, style profiles, scratchpad notes, and meeting notes on disk.
 */
class LocalStateStore {
  constructor(baseDir) {
    fs.mkdirSync(baseDir, { recursive: true });
    this.dbPath = path.join(baseDir, 'relayspeak.db');
    this.db = new DatabaseSync(this.dbPath);
    this.initSchema();
  }

  initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS dictation_history (
        id TEXT PRIMARY KEY,
        sort_index INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS dictionary_entries (
        id TEXT PRIMARY KEY,
        sort_index INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS snippets (
        id TEXT PRIMARY KEY,
        sort_index INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS style_profiles (
        id TEXT PRIMARY KEY,
        sort_index INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS scratchpad_notes (
        id TEXT PRIMARY KEY,
        sort_index INTEGER NOT NULL,
        data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS meeting_notes (
        id TEXT PRIMARY KEY,
        sort_index INTEGER NOT NULL,
        data TEXT NOT NULL
      );
    `);
  }

  readMeta(key) {
    const row = this.db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key);
    return row ? row.value : null;
  }

  _safeParse(raw, fallback) {
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  readCollection(table) {
    const rows = this.db.prepare(`SELECT data FROM ${table} ORDER BY sort_index ASC`).all();
    return rows.map((r) => this._safeParse(r.data, null)).filter(Boolean);
  }

  writeCollection(table, items) {
    this.db.prepare(`DELETE FROM ${table}`).run();
    const insert = this.db.prepare(`INSERT INTO ${table} (id, sort_index, data) VALUES (?, ?, ?)`);
    items.forEach((item, idx) => {
      insert.run(String(item.id || `${table}_${idx}`), idx, JSON.stringify(item));
    });
  }

  loadPayload() {
    const initialized = this.readMeta('initialized');
    if (!initialized) return null;

    const settingsRaw = this.readMeta('settings');
    const onboardingStep = this.readMeta('onboarding_step') || 'complete';
    return {
      onboardingStep,
      settings: settingsRaw ? this._safeParse(settingsRaw, {}) : {},
      history: this.readCollection('dictation_history'),
      dictionary: this.readCollection('dictionary_entries'),
      snippets: this.readCollection('snippets'),
      styles: this.readCollection('style_profiles'),
      scratchpad: this.readCollection('scratchpad_notes'),
      meetings: this.readCollection('meeting_notes'),
    };
  }

  savePayload(payload) {
    if (!payload || typeof payload !== 'object') return { ok: false };
    const upsertMeta = this.db.prepare(
      'INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    this.db.exec('BEGIN');
    try {
      upsertMeta.run('initialized', '1');
      upsertMeta.run('onboarding_step', String(payload.onboardingStep || 'complete'));
      upsertMeta.run('settings', JSON.stringify(payload.settings || {}));
      this.writeCollection('dictation_history', Array.isArray(payload.history) ? payload.history : []);
      this.writeCollection('dictionary_entries', Array.isArray(payload.dictionary) ? payload.dictionary : []);
      this.writeCollection('snippets', Array.isArray(payload.snippets) ? payload.snippets : []);
      this.writeCollection('style_profiles', Array.isArray(payload.styles) ? payload.styles : []);
      this.writeCollection('scratchpad_notes', Array.isArray(payload.scratchpad) ? payload.scratchpad : []);
      this.writeCollection('meeting_notes', Array.isArray(payload.meetings) ? payload.meetings : []);
      this.db.exec('COMMIT');
      return { ok: true };
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  close() {
    try {
      this.db.close();
    } catch {
      // already closed
    }
  }
}

module.exports = { LocalStateStore };
