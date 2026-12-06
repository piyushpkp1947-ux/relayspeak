# Security Policy

## Architectural Privacy & Security Controls

1. **No Screen Capture:** RelaySpeak does not request desktop screen-capture bitmaps for dictation context. Per-app formatting uses only the foreground executable process name and window title (`desktop/electron/win32Bridge.cjs`).
2. **Local SQLite Storage:** All workspace history, personal dictionary terms, snippets, styles, scratchpad tabs, and meeting notes live locally inside `%APPDATA%\RelaySpeak\relayspeak.db` (`desktop/electron/localStateStore.cjs`) with zero external backend servers.
3. **Local Secret Storage:** Optional user-owned BYOK API keys are encrypted at rest via Electron `safeStorage` / Windows DPAPI (`desktop/electron/credentialStore.cjs`) and never written to browser `localStorage` or third-party servers.
4. **Encrypted Crash Recovery:** Buffered dictation audio clips are encrypted with per-install `AES-256-GCM` keys (`desktop/electron/localRecoveryStore.cjs`) and stored locally inside the user's OS profile directory.
5. **Opt-In Auto-Start & Mic Release:** Windows startup (`launchAtLogin`) defaults to `false` and never re-adds itself if turned off; microphone streams close immediately upon hotkey release (`micOnlyWhileHolding`).

## Reporting a Vulnerability

Please report security issues privately through GitHub Security Advisories (**Security -> Advisories -> Report a vulnerability**) rather than opening a public issue. Include reproduction steps, affected component (`desktop/electron/` or `desktop/src/`), and impact assessment.
