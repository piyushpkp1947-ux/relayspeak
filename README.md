# RelaySpeak

> Local-first, open-source voice dictation for **Windows, macOS & Linux** (plus an installable **iOS/Android PWA Companion**) powered by `whisper.cpp`, zero-knowledge **AES-256-GCM** cross-device/team sync, and optional DPAPI/Keychain BYOK providers. Zero accounts, zero subscriptions, zero screenshots.

![RelaySpeak workspace preview](./docs/relayspeak-preview.png)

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
