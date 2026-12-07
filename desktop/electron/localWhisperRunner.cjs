const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const { execFile, execFileSync } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const MODEL_FILES = {
  'whisper-tiny.en': 'ggml-tiny.en.bin',
  'whisper-base.en': 'ggml-base.en.bin',
  'whisper-small.en': 'ggml-small.en.bin',
  'whisper-large-v3-turbo-q5_0': 'ggml-large-v3-turbo-q5_0.bin',
};

const MODEL_URLS = {
  'whisper-tiny.en': 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin',
  'whisper-base.en': 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin',
  'whisper-small.en': 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin',
  'whisper-large-v3-turbo-q5_0': 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin',
};

const WIN64_BINARY_URL =
  'https://github.com/ggml-org/whisper.cpp/releases/download/v1.8.3/whisper-bin-x64.zip';

function resolveSystemBinary() {
  if (process.platform === 'win32') return null;
  const candidates = [
    '/opt/homebrew/bin/whisper-cli',
    '/usr/local/bin/whisper-cli',
    '/usr/bin/whisper-cli',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  try {
    const found = execFileSync('which', ['whisper-cli'], { encoding: 'utf8', timeout: 2000 }).trim();
    if (found && fs.existsSync(found)) return found;
  } catch {
    // not in PATH
  }
  return null;
}

function downloadToFile(url, destPath, onProgress, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https:') ? https : http;
    const req = client.get(
      url,
      {
        headers: { 'User-Agent': 'RelaySpeak-Desktop/0.2.0' },
        timeout: 120_000,
      },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location &&
          maxRedirects > 0
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          if (!/^https?:/i.test(nextUrl)) {
            reject(new Error(`Blocked non-HTTP redirect scheme: ${nextUrl}`));
            return;
          }
          resolve(downloadToFile(nextUrl, destPath, onProgress, maxRedirects - 1));
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode} while downloading ${url}`));
          return;
        }

        const total = Number(res.headers['content-length'] || 0);
        let received = 0;
        const out = fs.createWriteStream(destPath);
        res.on('data', (chunk) => {
          received += chunk.length;
          if (onProgress) {
            const pct = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 50;
            onProgress(pct, received, total);
          }
        });
        out.on('finish', () => out.close(() => resolve(destPath)));
        out.on('error', (err) => {
          out.close();
          reject(err);
        });
        res.pipe(out);
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error(`Timeout downloading ${url}`)));
  });
}

function findFilesRecursive(dir, results = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findFilesRecursive(full, results);
    } else {
      results.push(full);
    }
  }
  return results;
}

/**
 * Cross-platform offline whisper.cpp runner & model downloader (Windows / macOS / Linux).
 */
class LocalWhisperRunner {
  constructor(baseDir) {
    this.modelsDir = path.join(baseDir, 'models');
    fs.mkdirSync(this.modelsDir, { recursive: true });
    const appData = process.env.APPDATA ? path.resolve(process.env.APPDATA) : '';
    const resolvedBase = path.resolve(baseDir);
    this.legacyModelsDir =
      appData && resolvedBase.startsWith(`${appData}${path.sep}`)
        ? path.join(appData, 'RelaySpeak', 'models')
        : null;
    this.binaryName = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
    this.binaryPath = path.join(this.modelsDir, this.binaryName);
  }

  _modelCandidatePaths(filename) {
    const dirs = [this.modelsDir];
    if (this.legacyModelsDir && this.legacyModelsDir !== this.modelsDir) {
      dirs.push(this.legacyModelsDir);
    }
    return dirs.map((d) => path.join(d, filename));
  }

  _resolveModelFile(modelId = 'whisper-base.en') {
    const filename = MODEL_FILES[modelId] || MODEL_FILES['whisper-base.en'];
    for (const candidate of this._modelCandidatePaths(filename)) {
      if (fs.existsSync(candidate)) return candidate;
    }
    // Fallback to any installed GGML model so local dictation works if user switches models before downloading
    for (const fallbackFile of Object.values(MODEL_FILES)) {
      for (const candidate of this._modelCandidatePaths(fallbackFile)) {
        if (fs.existsSync(candidate)) return candidate;
      }
    }
    return null;
  }

  _activeBinaryPath() {
    if (fs.existsSync(this.binaryPath)) return this.binaryPath;
    if (this.legacyModelsDir) {
      const legacyBin = path.join(this.legacyModelsDir, this.binaryName);
      if (fs.existsSync(legacyBin)) return legacyBin;
    }
    return resolveSystemBinary();
  }

  getStatus() {
    const installedModels = Object.entries(MODEL_FILES)
      .filter(([, filename]) => this._modelCandidatePaths(filename).some((p) => fs.existsSync(p)))
      .map(([id]) => id);
    const activeBin = this._activeBinaryPath();
    const hasBinary = Boolean(activeBin);
    const installHint =
      process.platform === 'win32'
        ? 'whisper-cli.exe not installed yet'
        : process.platform === 'darwin'
        ? 'Run `brew install whisper-cpp` or place whisper-cli in modelsDir'
        : 'Install whisper-cli in PATH or modelsDir';
    return {
      available: hasBinary && installedModels.length > 0,
      binaryInstalled: hasBinary,
      runtime: hasBinary ? activeBin : installHint,
      modelsDir: this.modelsDir,
      models: installedModels,
    };
  }

  async downloadRuntime(modelId = 'whisper-tiny.en', onProgress = () => {}, urlOverrides = {}) {
    const modelFilename = MODEL_FILES[modelId] || MODEL_FILES['whisper-tiny.en'];
    const modelDest = path.join(this.modelsDir, modelFilename);
    const binaryUrl = urlOverrides.binaryUrl || WIN64_BINARY_URL;
    const modelUrl = urlOverrides.modelUrl || MODEL_URLS[modelId] || MODEL_URLS['whisper-tiny.en'];

    const tmpZip = path.join(this.modelsDir, `whisper-bin-${Date.now()}.zip`);
    const tmpExtractDir = path.join(this.modelsDir, `_extract_${Date.now()}`);
    const tmpModelPart = `${modelDest}.part`;

    try {
      const shouldFetchBinary =
        !this._activeBinaryPath() && (process.platform === 'win32' || Boolean(urlOverrides.binaryUrl));

      if (shouldFetchBinary) {
        onProgress({ stage: 'binary', percent: 5, message: `Downloading ${this.binaryName}...` });
        await downloadToFile(binaryUrl, tmpZip, (pct) => {
          onProgress({
            stage: 'binary',
            percent: Math.round(5 + pct * 0.35),
            message: `Downloading ${this.binaryName} (${pct}%)...`,
          });
        });

        fs.mkdirSync(tmpExtractDir, { recursive: true });
        if (process.platform === 'win32') {
          const z = tmpZip.replace(/'/g, "''");
          const d = tmpExtractDir.replace(/'/g, "''");
          await execFileAsync(
            'powershell.exe',
            [
              '-NoProfile',
              '-NonInteractive',
              '-Command',
              `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${z}', '${d}')`,
            ],
            { windowsHide: true, timeout: 60_000 }
          );
        } else {
          await execFileAsync('unzip', ['-o', tmpZip, '-d', tmpExtractDir], { timeout: 60_000 });
        }

        const extracted = findFilesRecursive(tmpExtractDir);
        const exeFile =
          extracted.find((f) => path.basename(f).toLowerCase() === 'whisper-cli.exe') ||
          extracted.find((f) => path.basename(f).toLowerCase() === 'whisper-cli') ||
          extracted.find((f) => path.basename(f).toLowerCase() === 'main.exe');
        if (!exeFile) {
          throw new Error('Archive did not contain whisper-cli binary.');
        }
        fs.copyFileSync(exeFile, this.binaryPath);
        if (process.platform !== 'win32') {
          fs.chmodSync(this.binaryPath, 0o755);
        }
        for (const f of extracted) {
          if (f.toLowerCase().endsWith('.dll') || f.toLowerCase().endsWith('.dylib') || f.toLowerCase().endsWith('.so')) {
            fs.copyFileSync(f, path.join(this.modelsDir, path.basename(f)));
          }
        }
      }

      if (!fs.existsSync(modelDest)) {
        onProgress({ stage: 'model', percent: 45, message: `Downloading ${modelFilename}...` });
        await downloadToFile(modelUrl, tmpModelPart, (pct) => {
          onProgress({
            stage: 'model',
            percent: Math.round(45 + pct * 0.52),
            message: `Downloading ${modelFilename} (${pct}%)...`,
          });
        });
        fs.renameSync(tmpModelPart, modelDest);
      }

      const status = this.getStatus();
      onProgress({
        stage: 'done',
        percent: 100,
        message: status.binaryInstalled
          ? `Ready: ${path.basename(status.runtime)} + ${modelFilename}`
          : `Downloaded ${modelFilename}. Install whisper-cpp via Homebrew/package manager to activate.`,
      });
      return status;
    } finally {
      try {
        if (fs.existsSync(tmpZip)) fs.rmSync(tmpZip, { force: true });
        if (fs.existsSync(tmpModelPart)) fs.rmSync(tmpModelPart, { force: true });
        if (fs.existsSync(tmpExtractDir)) fs.rmSync(tmpExtractDir, { recursive: true, force: true });
      } catch {
        // best-effort cleanup
      }
    }
  }

  async transcribeFile(wavPath, modelId = 'whisper-base.en') {
    const modelFile = this._resolveModelFile(modelId);
    const bin = this._activeBinaryPath();
    if (!bin || !modelFile || !fs.existsSync(modelFile)) {
      throw new Error(
        `Local offline binary or model missing in ${this.modelsDir}. Download the GGML model in Privacy & Local AI settings.`
      );
    }
    const { stdout } = await execFileAsync(
      bin,
      ['-m', modelFile, '-f', wavPath, '--no-timestamps', '-nt'],
      { windowsHide: true, timeout: 60_000 }
    );
    return stdout.trim();
  }
}

module.exports = { LocalWhisperRunner, MODEL_FILES };
