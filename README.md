# RelaySpeak

> Local-first, open-source Windows voice dictation powered by `whisper.cpp` (with optional DPAPI-protected BYOK providers). No accounts, no subscriptions, no screenshots, and zero word caps.

![RelaySpeak workspace preview](./docs/relayspeak-preview.png)

## Why RelaySpeak?

- **Pure Standalone Desktop App:** Opens directly into your local SQLite (`node:sqlite`) workspace—zero sign-up gates, zero cloud sync dependency, and unlimited dictation.
- **1-Click `whisper-cli.exe` + GGML Downloader:** Install `whisper-cli.exe` and `ggml-tiny.en.bin` or `ggml-base.en.bin` directly inside **Privacy & Local AI** settings to transcribe 100% offline.
- **Optional BYOK Cloud Providers:** Store your own OpenAI, Deepgram, or Groq key encrypted via Electron `safeStorage` / Windows DPAPI.
- **Zero Screenshots & Mic-Only-On-Hold:** Active-window tone detection reads only the foreground process name/title (`desktop/electron/win32Bridge.cjs`). Audio capture opens only while holding your shortcut.
- **F1–F12 & Mouse4/Mouse5 Hotkeys:** Global single-key function shortcuts, extra mouse side buttons, or standard chords with VS Code / PowerShell safe-paste protection.
- **AES-256-GCM Encrypted Crash Recovery:** Interrupted recordings buffer safely to local encrypted storage for 1-click offline retry.
- **WASAPI Bot-Free Meeting Notetaker:** Mixes Windows system audio loopback (`setDisplayMediaRequestHandler` `audio: 'loopback'`) + mic locally without any bot joining calls.
- **Post-Paste Auto-Learn Dictionary:** Watches post-paste edits locally to learn jargon, acronyms, and proper nouns automatically.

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

## Packaging Windows Installers (`.exe`)

Requires Windows (`win32`) with Node 22+:

```bash
cd desktop
npm run pack:win
```

Outputs NSIS installer (`RelaySpeak Setup <version>.exe`) and portable executable (`RelaySpeak <version>.exe`) under `desktop/release/`.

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
