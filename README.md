# RelaySpeak

> **Studio-grade, open-source AI voice dictation for Windows, macOS & Linux.** Plug in your own free API key (Groq / Deepgram / OpenAI / Gemini) for **instant, ultra-accurate dictation in 60 seconds** — or run **100% offline** with `whisper.cpp` + Ollama. Zero accounts, zero subscriptions, zero screenshots.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Cross-Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS%20%7C%20Linux-111827.svg)](https://github.com/piyushpkp1947-ux/relayspeak/releases)
[![Privacy](https://img.shields.io/badge/Privacy-Zero%20Telemetry%20%7C%20Local%20SQLite-16a34a.svg)](#why-relayspeak)

![RelaySpeak workspace preview](./docs/relayspeak-preview.png)

## 60-Second Setup (Instant AI Dictation, Free)

1. **Download & Install:** Grab the latest installer for **Windows** (`.exe`), **macOS** (`.dmg`), or **Linux** (`.AppImage` / `.deb`) from [GitHub Releases](https://github.com/piyushpkp1947-ux/relayspeak/releases).
2. **Plug in Your Free API Key (Recommended for 8 GB / CPU Laptops):**
   - Get a free **Groq** key at [console.groq.com/keys](https://console.groq.com/keys) (no credit card required).
   - Open **RelaySpeak → Settings → Privacy & Local AI**:
     - **Active transcription mode:** `BYOK` → **Groq Whisper / Llama 3.3** (`whisper-large-v3-turbo`) → paste & save your key *(encrypted locally with Windows DPAPI / macOS Keychain)*.
     - **Post-processing AI engine:** `BYOK Cloud LLM` → **Groq Llama 3.3 70B Versatile** *(reuses the same Groq key for instant grammar, punctuation & Command Mode)*.
   - *(Prefer 100% offline? Keep **Local Whisper** + optional **Ollama** — zero internet required.)*
3. **Dictate Anywhere:**
   - Click into any app (VS Code, Cursor, Chrome, Slack, Notepad) and press **`Ctrl + Space`** (tap to start/stop), hold **`Ctrl + Win`** / **`F8`**, or click the floating pill.

## Why RelaySpeak?

- **Pure Standalone Desktop App:** Opens directly into your local SQLite (`node:sqlite`) workspace—zero sign-up gates, zero cloud sync dependency, and unlimited dictation.
- **1-Click `whisper-cli.exe` + GGML Downloader & Optional Ollama / BYOK LLM Cleanup:** Transcribe 100% offline via `whisper.cpp` (`tiny.en`, `base.en`, `small.en`, or quantized `large-v3-turbo-q5_0` for 100+ languages & noisy/accented speech), and optionally enable a local **Ollama (`llama3.2` / `qwen2.5`)** or **BYOK Cloud LLM** (`OpenAI`, `Groq`, `Gemini`) post-processor for full semantic rewriting and Command Mode while keeping math, code, and dictionary terms verbatim.
- **Optional BYOK Cloud Providers:** Store your own OpenAI, Deepgram, or Groq key encrypted via Electron `safeStorage` / Windows DPAPI.
- **Zero Screenshots & Mic-Only-On-Hold:** Active-window tone detection reads only the foreground process name/title (`desktop/electron/win32Bridge.cjs`). Audio capture opens only while holding your shortcut.
- **F1–F12 & Mouse4/Mouse5 Hotkeys:** Global single-key function shortcuts, extra mouse side buttons, or standard chords with VS Code / PowerShell safe-paste protection.
- **AES-256-GCM Encrypted Crash Recovery:** Interrupted recordings buffer safely to local encrypted storage for 1-click offline retry.
- **WASAPI / CoreAudio / PipeWire Loopback Notetaker:** Capture system audio + mic locally without any bot joining calls.
- **Post-Paste Auto-Learn Dictionary:** Watches post-paste edits locally to learn jargon, acronyms, and proper nouns automatically.
- **Zero-Server E2EE Cross-Device & Team Sync:** Encrypt Dictionary, Snippets, Styles & Scratchpad with `PBKDF2-SHA256` + `AES-256-GCM` (`relayspeak-sync.rpack.enc`) and merge per record across Shared Folders (iCloud Drive, OneDrive, Dropbox, Syncthing), custom WebDAV/HTTP URLs, or one-click Team Packs.
- **Installable iOS & Android PWA Companion:** Open `docs/companion.html` on iPhone Safari or Android Chrome ("Add to Home Screen") for voice capture and Web-Crypto-compatible `.rpack.enc` sync via Files / iCloud Drive.

## Quick Start (Development)

```bash
cd desktop
npm install
npm test
npm run dev
```

To open Electron with the local Vite dev server:

```bash
cd desktop
npm run dev:electron
```

## Packaging Cross-Platform Installers

```bash
cd desktop
npm run pack:win    # Windows Setup & Portable .exe
npm run pack:mac    # macOS Universal DMG & ZIP (macOS host)
npm run pack:linux  # Linux AppImage & deb (Linux host)
```

Git tags matching `v*` automatically build and attach Windows, macOS, and Linux installers under GitHub Releases via `.github/workflows/release.yml`.

## GitHub Pages Landing Site

Static landing, privacy, and license pages live in `docs/` (`docs/index.html`) with zero build steps or environment secrets required.

## Repository Structure

```text
desktop/
  build/        # 1024x1024 PNG & multi-size .ico icons
  e2e/          # Playwright end-to-end specs
  electron/     # Main process, SQLite store, Win32 hooks, WASAPI loopback, whisper.cpp downloader
  src/          # React + TypeScript workspace & tray overlay pill
  tests/        # Node built-in runtime tests (npm test)
docs/           # Static GitHub Pages site
.github/
  workflows/    # CI & automated GitHub Release .exe workflows
```

## License

[MIT](./LICENSE)
