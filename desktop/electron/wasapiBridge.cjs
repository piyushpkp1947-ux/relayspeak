const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

/**
 * Windows WASAPI / multimedia audio bridge & post-paste correction detector.
 * Enumerates active capture/render endpoints for bot-free meeting notes and tracks
 * meeting recording clip paths cleanly inside userData.
 */
class WasapiMeetingBridge {
  constructor(baseDir) {
    this.recordingsDir = path.join(baseDir, 'meeting_clips');
    fs.mkdirSync(this.recordingsDir, { recursive: true });
    this.activeSessions = new Map();
  }

  async listAudioEndpoints() {
    if (process.platform === 'darwin') {
      try {
        const { stdout } = await execFileAsync(
          'system_profiler',
          ['SPAudioDataType', '-json'],
          { timeout: 4000 }
        );
        const parsed = JSON.parse(stdout || '{}');
        const items = parsed?.SPAudioDataType?.[0]?._items || [];
        const devices = items
          .filter((x) => x && x._name)
          .map((x, idx) => ({ id: `mac_audio_${idx}`, name: String(x._name), status: 'OK' }));
        return {
          captureDevices: devices.length > 0 ? devices : [{ id: 'default', name: 'CoreAudio Default Mic', status: 'OK' }],
          loopbackReady: true,
        };
      } catch {
        return { captureDevices: [{ id: 'default', name: 'CoreAudio Default Mic', status: 'OK' }], loopbackReady: true };
      }
    }

    if (process.platform === 'linux') {
      try {
        const { stdout } = await execFileAsync('pactl', ['list', 'short', 'sources'], { timeout: 3000 });
        const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
        const devices = lines.map((line, idx) => {
          const cols = line.split(/\s+/);
          return { id: `linux_audio_${idx}`, name: cols[1] || `Source ${idx + 1}`, status: 'OK' };
        });
        return {
          captureDevices: devices.length > 0 ? devices : [{ id: 'default', name: 'PulseAudio/PipeWire Default', status: 'OK' }],
          loopbackReady: true,
        };
      } catch {
        return { captureDevices: [{ id: 'default', name: 'PulseAudio/PipeWire Default', status: 'OK' }], loopbackReady: false };
      }
    }

    if (process.platform !== 'win32') {
      return {
        captureDevices: [{ id: 'default', name: 'Default Microphone', status: 'OK' }],
        loopbackReady: false,
      };
    }
    const script = `
Get-CimInstance Win32_SoundDevice | Select-Object Name,Status | ConvertTo-Json -Compress
`;
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { windowsHide: true, timeout: 4000 }
      );
      const parsed = JSON.parse(stdout.trim() || '[]');
      const items = Array.isArray(parsed) ? parsed : [parsed];
      const captureDevices = items
        .filter((x) => x && x.Name)
        .map((x, idx) => ({ id: `win_audio_${idx}`, name: String(x.Name), status: String(x.Status || 'OK') }));
      return {
        captureDevices:
          captureDevices.length > 0
            ? captureDevices
            : [{ id: 'default', name: 'Default Windows Audio Device', status: 'OK' }],
        loopbackReady: true,
      };
    } catch {
      return {
        captureDevices: [{ id: 'default', name: 'Default Windows Audio Device' }],
        loopbackReady: true,
      };
    }
  }

  startSession(meetingId, title = 'Untitled Meeting') {
    const safeId = String(meetingId || `mtg_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '') || `mtg_${Date.now()}`;
    const filePath = path.join(this.recordingsDir, `${safeId}.webm`);
    const meta = {
      meetingId: safeId,
      title,
      filePath,
      startedAt: new Date().toISOString(),
    };
    this.activeSessions.set(safeId, meta);
    return meta;
  }

  finishSession(meetingId, audioBuffer = null) {
    const safeId = String(meetingId || '').replace(/[^a-zA-Z0-9_-]/g, '') || `mtg_${Date.now()}`;
    const meta = this.activeSessions.get(safeId) || {
      meetingId: safeId,
      filePath: path.join(this.recordingsDir, `${safeId}.webm`),
      startedAt: new Date().toISOString(),
    };
    if (audioBuffer && Buffer.byteLength(audioBuffer) > 0) {
      fs.writeFileSync(meta.filePath, Buffer.from(audioBuffer), { mode: 0o600 });
    }
    this.activeSessions.delete(safeId);
    return {
      ...meta,
      endedAt: new Date().toISOString(),
      byteLength: fs.existsSync(meta.filePath) ? fs.statSync(meta.filePath).size : 0,
    };
  }
}

/**
 * Compares inserted transcript tokens with user-edited text after paste to identify
 * domain jargon, acronyms, or proper nouns to auto-learn into Dictionary.
 */
function extractLearnedDictionaryTerms(insertedText, editedText) {
  const beforeTokens = String(insertedText || '').trim().split(/\s+/).filter(Boolean);
  const afterTokens = String(editedText || '').trim().split(/\s+/).filter(Boolean);
  if (beforeTokens.length === 0 || afterTokens.length === 0) return [];

  const beforeLower = new Set(beforeTokens.map((t) => t.replace(/[.,!?;:"'()]/g, '').toLowerCase()));
  const candidates = [];
  for (const rawTok of afterTokens) {
    const clean = rawTok.replace(/^[.,!?;:"'()]+|[.,!?;:"'()]+$/g, '');
    if (clean.length < 3 || clean.length > 60) continue;
    const isTechnicalOrProper =
      /[A-Z]{2,}|[a-z][A-Z]|[_.-]/.test(clean) || !beforeLower.has(clean.toLowerCase());
    if (isTechnicalOrProper && !beforeTokens.includes(clean)) {
      candidates.push(clean);
    }
  }
  return Array.from(new Set(candidates)).slice(0, 5);
}

module.exports = { WasapiMeetingBridge, extractLearnedDictionaryTerms };
