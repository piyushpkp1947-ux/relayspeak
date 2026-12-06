import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  FolderSync,
  KeyRound,
  Mic,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { AVAILABLE_MICROPHONES, SUPPORTED_LANGUAGES } from '../services/seedData';
import type { DownloadProgressEvent } from '../services/dataLayer';
import { useAppState } from '../hooks/useAppState';
import { Button } from '../components/ui/Button';
import { DataCard } from '../components/ui/DataCard';
import { KeycapShortcutRecorder } from '../components/ui/KeycapShortcutRecorder';
import { StatusBanner } from '../components/ui/StatusBanner';
import { ToggleSwitch } from '../components/ui/ToggleSwitch';
import type {
  ByokLlmProvider,
  ByokProvider,
  CleanupIntensity,
  LlmPostProcessMode,
  LocalModelId,
  LocalRuntimeStatus,
  RelayBarDockPosition,
  SttEngineMode,
  SyncConfig,
  SyncMode,
} from '../types/domain';

export interface SettingsPageProps {
  section: 'general' | 'privacy';
}

export function SettingsPage({ section }: SettingsPageProps) {
  const {
    data,
    setRoute,
    setOnboardingStep,
    updateSettings,
    saveByokKey,
    clearByokKey,
    clearAllHistory,
    getLocalRuntimeStatus,
    downloadLocalRuntime,
    checkOllamaStatus,
    pickIdeWorkspace,
    getSyncStatus,
    configureSync,
    pickSyncFolder,
    runSyncNow,
    exportTeamPack,
    importTeamPack,
    learnTermsFromCorrection,
    resetDemoData,
    showToast,
  } = useAppState();
  const [byokProviderInput, setByokProviderInput] = useState<ByokProvider>('openai');
  const [byokApiKeyInput, setByokApiKeyInput] = useState('');
  const [byokError, setByokError] = useState<string | null>(null);
  const [runtimeStatus, setRuntimeStatus] = useState<LocalRuntimeStatus | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgressEvent | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [ollamaStatus, setOllamaStatus] = useState<{ running: boolean; models: string[]; error?: string } | null>(null);
  const [ollamaUrlDraft, setOllamaUrlDraft] = useState('');
  const [ollamaModelDraft, setOllamaModelDraft] = useState('');
  const [syncConfig, setSyncConfig] = useState<SyncConfig | null>(null);
  const [syncPassphrase, setSyncPassphrase] = useState('');
  const [syncEndpointInput, setSyncEndpointInput] = useState('');
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getLocalRuntimeStatus().then((status) => {
      if (active) setRuntimeStatus(status);
    });
    void getSyncStatus().then((cfg) => {
      if (active) {
        setSyncConfig(cfg);
        setSyncEndpointInput(cfg.endpointUrl || '');
      }
    });
    return () => {
      active = false;
    };
  }, [getLocalRuntimeStatus, getSyncStatus]);

  if (!data) return null;

  const s = data.settings;
  const effectiveProvider: ByokProvider = s.byokProvider || byokProviderInput;
  const activeModelInstalled = Boolean(
    runtimeStatus?.binaryInstalled && runtimeStatus.models.includes(s.localModelId)
  );

  const handleSaveByok = async (e: FormEvent) => {
    e.preventDefault();
    setByokError(null);
    try {
      await saveByokKey(effectiveProvider, byokApiKeyInput);
      setByokApiKeyInput('');
    } catch (err) {
      setByokError(err instanceof Error ? err.message : 'Unable to save BYOK key.');
    }
  };

  const handleDownloadRuntime = async () => {
    setDownloadError(null);
    setDownloading(true);
    setDownloadProgress({ stage: 'binary', percent: 10, message: 'Preparing download...' });
    try {
      const nextStatus = await downloadLocalRuntime(s.localModelId, (evt) => {
        setDownloadProgress(evt);
      });
      setRuntimeStatus(nextStatus);
      showToast('success', `Installed whisper-cli.exe and ${s.localModelId} locally.`);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloading(false);
    }
  };

  const handleCheckClipboardAutoLearn = async () => {
    const latest = data.history.find((h) => h.status === 'completed' && h.cleanedTranscript);
    if (!latest) {
      showToast('info', 'Dictate something first so auto-learn has a reference paste.');
      return;
    }
    try {
      const clipText = (await navigator.clipboard?.readText?.()) || '';
      if (!clipText.trim() || clipText.trim() === latest.cleanedTranscript.trim()) {
        showToast('info', 'No corrected text found on clipboard yet.');
        return;
      }
      const added = await learnTermsFromCorrection(latest.cleanedTranscript, clipText);
      if (added.length === 0) {
        showToast('info', 'No new specialized vocabulary detected from clipboard.');
      }
    } catch {
      showToast('info', 'Background auto-learn watches Windows clipboard automatically after paste.');
    }
  };

  const shortcutList = [
    s.pushToTalkKeys,
    s.handsFreeKeys,
    s.commandModeKeys,
    s.scratchpadKeys,
  ];
  const hasConflict = (val: string) =>
    shortcutList.filter((k) => k === val).length > 1
      ? 'Conflicts with another shortcut'
      : undefined;

  const toggleLanguage = (code: string) => {
    const exists = s.languages.includes(code);
    const next = exists
      ? s.languages.filter((c) => c !== code)
      : [...s.languages, code];
    if (next.length === 0) return;
    void updateSettings({ languages: next });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text">Settings</h1>
          <p className="text-sm text-muted">
            Configure Windows hotkeys, audio devices, local whisper.cpp runtime, and privacy guardrails.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant={section === 'general' ? 'primary' : 'secondary'}
            onClick={() => setRoute('settings-general')}
          >
            General &amp; Shortcuts
          </Button>
          <Button
            size="sm"
            variant={section === 'privacy' ? 'primary' : 'secondary'}
            onClick={() => setRoute('settings-privacy')}
          >
            Privacy &amp; Local AI
          </Button>
        </div>
      </div>

      {/* S13: General, Audio & Shortcuts */}
      {section === 'general' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <DataCard
            title="System & Audio"
            subtitle="Windows desktop integration preferences"
            actions={
              <Button
                variant="secondary"
                size="sm"
                icon={<Mic className="h-3.5 w-3.5" />}
                onClick={() => void setOnboardingStep('mic')}
              >
                Run Setup Wizard
              </Button>
            }
          >
            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="settings-mic" className="text-xs font-medium text-muted">
                  Active microphone
                </label>
                <select
                  id="settings-mic"
                  value={s.activeMicId}
                  onChange={(e) => void updateSettings({ activeMicId: e.target.value })}
                  className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {AVAILABLE_MICROPHONES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="cleanup-level" className="text-xs font-medium text-muted">
                  Auto-cleanup intensity
                </label>
                <select
                  id="cleanup-level"
                  value={s.cleanupIntensity}
                  onChange={(e) =>
                    void updateSettings({ cleanupIntensity: e.target.value as CleanupIntensity })
                  }
                  className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <option value="light">Light (only um/uh fillers)</option>
                  <option value="standard">Standard (fillers + false starts)</option>
                  <option value="polished">Polished (aggressive prose cleanup)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="overlay-dock" className="text-xs font-medium text-muted">
                  Floating status pill dock position
                </label>
                <select
                  id="overlay-dock"
                  value={s.relayBarDock}
                  onChange={(e) =>
                    void updateSettings({ relayBarDock: e.target.value as RelayBarDockPosition })
                  }
                  className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <option value="bottom-center">Bottom Center (Default)</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="bottom-right">Bottom Right</option>
                  <option value="top-left">Top Left</option>
                  <option value="top-center">Top Center</option>
                  <option value="top-right">Top Right</option>
                  <option value="tray-hidden">Hidden Until Dictating (Tray Only)</option>
                </select>
              </div>

              <ToggleSwitch
                label="Incremental live streaming output"
                description="Display spoken words progressively during long dictation sessions."
                checked={s.streamingInsertEnabled}
                onCheckedChange={(v) => void updateSettings({ streamingInsertEnabled: v })}
              />
              <ToggleSwitch
                label="Preserve math notation & code identifiers"
                description="Prevent auto-formatting from altering equations, LaTeX, CLI flags, or symbol names."
                checked={s.preserveMathAndCode}
                onCheckedChange={(v) => void updateSettings({ preserveMathAndCode: v })}
              />
              <ToggleSwitch
                label="Launch at Windows login (strict opt-in)"
                description="Disabled by default. Never re-adds itself if turned off."
                checked={s.launchAtLogin}
                onCheckedChange={(v) => void updateSettings({ launchAtLogin: v })}
              />
              <ToggleSwitch
                label="Coding terminal safe-paste"
                description="Prevent accidental Enter submits in VS Code, PowerShell, and Warp."
                checked={s.terminalSafePaste}
                onCheckedChange={(v) => void updateSettings({ terminalSafePaste: v })}
              />
              <ToggleSwitch
                label="IDE @filename & symbol tagging (zero screenshots)"
                description="Maps spoken project file names (e.g. 'data layer dot ts') to @dataLayer.ts and exact camelCase symbols when dictating in VS Code, Cursor, or terminals."
                checked={Boolean(s.ideSymbolTagging)}
                onCheckedChange={(v) => void updateSettings({ ideSymbolTagging: v })}
              />
              {Boolean(s.ideSymbolTagging) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface p-3 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-text">
                      Workspace: {s.ideWorkspacePath || 'Default RelaySpeak index'}
                    </p>
                    <p className="text-muted">
                      {s.ideIndexedFiles?.length || 0} files · {s.ideIndexedSymbols?.length || 0} symbols indexed locally
                    </p>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => void pickIdeWorkspace()}>
                    Choose Project Folder
                  </Button>
                </div>
              )}
              <ToggleSwitch
                label="Restore clipboard after insert"
                description="Keep whatever was previously on your Windows clipboard intact."
                checked={s.restoreClipboard}
                onCheckedChange={(v) => void updateSettings({ restoreClipboard: v })}
              />
            </div>
          </DataCard>

          <div className="space-y-5">
            <DataCard
              title="Global Windows Shortcuts"
              subtitle="Click any binding to record a combo, single F1-F12 key, or Mouse4/Mouse5"
            >
              <div className="space-y-3">
                <KeycapShortcutRecorder
                  label="Push-to-Talk"
                  value={s.pushToTalkKeys}
                  conflictMessage={hasConflict(s.pushToTalkKeys)}
                  presets={['Ctrl+Win', 'F8', 'Mouse4', 'Mouse5']}
                  onChange={(combo) => void updateSettings({ pushToTalkKeys: combo })}
                />
                <KeycapShortcutRecorder
                  label="Hands-Free Toggle"
                  value={s.handsFreeKeys}
                  conflictMessage={hasConflict(s.handsFreeKeys)}
                  presets={['Ctrl+Win+Space', 'F9']}
                  onChange={(combo) => void updateSettings({ handsFreeKeys: combo })}
                />
                <KeycapShortcutRecorder
                  label="Command Mode"
                  value={s.commandModeKeys}
                  conflictMessage={hasConflict(s.commandModeKeys)}
                  onChange={(combo) => void updateSettings({ commandModeKeys: combo })}
                />
                <KeycapShortcutRecorder
                  label="Open Scratchpad"
                  value={s.scratchpadKeys}
                  conflictMessage={hasConflict(s.scratchpadKeys)}
                  onChange={(combo) => void updateSettings({ scratchpadKeys: combo })}
                />
              </div>
            </DataCard>

            <DataCard title="Dictation Languages (100+ supported)" subtitle="Select active languages for multi-lingual mixing">
              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const active = s.languages.includes(lang.code);
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => toggleLanguage(lang.code)}
                      className={[
                        'rounded-pill border px-2.5 py-1 text-xs font-medium cursor-pointer',
                        active
                          ? 'bg-accent text-on-accent border-accent'
                          : 'bg-surface text-text border-border hover:bg-surface-subtle',
                      ].join(' ')}
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>
            </DataCard>
          </div>
        </div>
      )}

      {/* S14: Privacy & Local AI */}
      {section === 'privacy' && (
        <div className="space-y-5">
          <StatusBanner
            variant="info"
            title="Zero-screenshot, 100% local SQLite by default"
            message="No account, no telemetry, no screenshots. Dictation works offline via whisper.cpp or optionally routes through your own API key."
          />

          <DataCard
            title="Transcription Engine (Local Offline / BYOK)"
            subtitle="Defaults to Local Whisper on your machine with one-click switch to your own cloud API key"
            badge={<KeyRound className="h-4 w-4 text-accent" aria-hidden="true" />}
          >
            <div className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="stt-engine" className="text-xs font-medium text-muted">
                  Active transcription mode
                </label>
                <select
                  id="stt-engine"
                  value={s.sttEngine}
                  onChange={(e) =>
                    void updateSettings({ sttEngine: e.target.value as SttEngineMode })
                  }
                  className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <option value="local_whisper">Local Offline (whisper.cpp — Unlimited &amp; Private)</option>
                  <option value="byok_cloud">BYOK (Your Own OpenAI / Deepgram / Groq Key)</option>
                </select>
              </div>

              {s.sttEngine === 'local_whisper' && (
                <div className="space-y-3 rounded-md border border-border bg-surface p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-1 flex-1 min-w-[220px]">
                      <label htmlFor="local-model-select" className="text-xs font-medium text-muted">
                        On-device whisper.cpp GGML model
                      </label>
                      <select
                        id="local-model-select"
                        value={s.localModelId}
                        onChange={(e) =>
                          void updateSettings({ localModelId: e.target.value as LocalModelId })
                        }
                        className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <option value="whisper-tiny.en">ggml-tiny.en.bin (~75 MB · lowest RAM)</option>
                        <option value="whisper-base.en">ggml-base.en.bin (~142 MB · balanced CPU)</option>
                        <option value="whisper-small.en">ggml-small.en.bin (~466 MB · sharper accents)</option>
                        <option value="whisper-large-v3-turbo-q5_0">ggml-large-v3-turbo-q5_0.bin (~547 MB · 100+ langs &amp; best offline accuracy)</option>
                      </select>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={downloading}
                      icon={activeModelInstalled ? <CheckCircle2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                      onClick={() => void handleDownloadRuntime()}
                    >
                      {activeModelInstalled ? 'Reinstall whisper-cli + Model' : 'Download whisper-cli + Model'}
                    </Button>
                  </div>

                  {downloadProgress && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span>{downloadProgress.message}</span>
                        <span className="font-mono">{downloadProgress.percent}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-pill bg-border">
                        <div
                          className="h-full bg-accent transition-all"
                          style={{ width: `${Math.min(100, Math.max(0, downloadProgress.percent))}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {downloadError && <StatusBanner variant="error" message={downloadError} compact />}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>
                      Runtime:{' '}
                      <strong className="text-text">
                        {runtimeStatus?.runtime || 'Checking local model directory...'}
                      </strong>
                    </span>
                    <span className="font-mono">
                      Models installed: {runtimeStatus?.models.length ? runtimeStatus.models.join(', ') : 'None yet'}
                    </span>
                  </div>
                </div>
              )}

              {s.sttEngine === 'byok_cloud' && (
                <form onSubmit={handleSaveByok} className="space-y-3 rounded-md border border-border bg-surface p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label htmlFor="byok-provider" className="text-xs font-medium text-muted">
                        Provider (Windows Credential Manager)
                      </label>
                      <select
                        id="byok-provider"
                        value={effectiveProvider}
                        onChange={(e) => {
                          const p = e.target.value as ByokProvider;
                          setByokProviderInput(p);
                          void updateSettings({ byokProvider: p });
                        }}
                        className="w-full rounded-md border border-border-input bg-bg px-3 py-1.5 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <option value="openai">OpenAI Whisper / GPT-4o-mini</option>
                        <option value="deepgram">Deepgram Nova Streaming</option>
                        <option value="groq">Groq Whisper / Llama 3.3</option>
                        <option value="gemini">Google Gemini 2.0 Flash</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="byok-key-input" className="text-xs font-medium text-muted">
                        API Key {s.byokKeyStored ? `(Stored: ••••${s.byokKeyLast4})` : '(Stored locally via DPAPI)'}
                      </label>
                      <input
                        id="byok-key-input"
                        type="password"
                        placeholder="sk-..."
                        value={byokApiKeyInput}
                        onChange={(e) => setByokApiKeyInput(e.target.value)}
                        className="w-full rounded-md border border-border-input bg-bg px-3 py-1.5 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                      />
                    </div>
                  </div>
                  {byokError && <StatusBanner variant="error" message={byokError} compact />}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" size="sm" variant="primary">
                      Save BYOK Key
                    </Button>
                    {s.byokKeyStored && (
                      <Button type="button" size="sm" variant="ghost" onClick={() => void clearByokKey()}>
                        Remove Key
                      </Button>
                    )}
                  </div>
                </form>
              )}
            </div>
          </DataCard>

          <DataCard
            title="AI Semantic Cleanup (Local Ollama / BYOK LLM)"
            subtitle="Optional LLM pass right behind whisper.cpp to rewrite messy speech smoothly and power Command Mode"
            badge={<Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />}
          >
            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="llm-mode-select" className="text-xs font-medium text-muted">
                  Post-processing AI engine
                </label>
                <select
                  id="llm-mode-select"
                  value={s.llmMode || 'off'}
                  onChange={(e) =>
                    void updateSettings({ llmMode: e.target.value as LlmPostProcessMode })
                  }
                  className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <option value="off">Rule-Based Cleanup Only (Fastest · Zero extra RAM)</option>
                  <option value="ollama">Local Ollama (llama3.2 / qwen2.5 — 100% Offline)</option>
                  <option value="byok_llm">BYOK Cloud LLM (OpenAI / Groq / Gemini)</option>
                </select>
              </div>

              {(s.llmMode || 'off') === 'ollama' && (
                <div className="space-y-3 rounded-md border border-border bg-surface p-3.5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label htmlFor="ollama-url" className="text-xs font-medium text-muted">
                        Ollama Endpoint URL
                      </label>
                      <input
                        id="ollama-url"
                        type="url"
                        value={ollamaUrlDraft || s.ollamaUrl || 'http://127.0.0.1:11434'}
                        onChange={(e) => setOllamaUrlDraft(e.target.value)}
                        onBlur={() => {
                          if (ollamaUrlDraft.trim()) {
                            void updateSettings({ ollamaUrl: ollamaUrlDraft.trim() });
                          }
                        }}
                        className="w-full rounded-md border border-border-input bg-bg px-3 py-1.5 text-sm font-mono text-text focus-visible:outline-2 focus-visible:outline-accent"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="ollama-model" className="text-xs font-medium text-muted">
                        Ollama Model (llama3.2 / qwen2.5)
                      </label>
                      <select
                        id="ollama-model"
                        value={ollamaModelDraft || s.ollamaModel || 'llama3.2:3b'}
                        onChange={(e) => {
                          setOllamaModelDraft(e.target.value);
                          void updateSettings({ ollamaModel: e.target.value });
                        }}
                        className="w-full rounded-md border border-border-input bg-bg px-3 py-1.5 text-sm font-mono text-text focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <option value="llama3.2:3b">llama3.2:3b (~2.0 GB · Meta Llama 3.2)</option>
                        <option value="llama3.2:1b">llama3.2:1b (~1.3 GB · Ultra-light)</option>
                        <option value="qwen2.5:3b">qwen2.5:3b (~1.9 GB · Qwen 2.5)</option>
                        <option value="qwen2.5:1.5b">qwen2.5:1.5b (~1.0 GB · Fast CPU)</option>
                        <option value="qwen2.5:7b">qwen2.5:7b (~4.7 GB · Highest quality)</option>
                        {(ollamaStatus?.models || [])
                          .filter((m) => !['llama3.2:3b', 'llama3.2:1b', 'qwen2.5:3b', 'qwen2.5:1.5b', 'qwen2.5:7b'].includes(m))
                          .map((m) => (
                            <option key={m} value={m}>
                              {m} (installed)
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-muted">
                      {ollamaStatus
                        ? ollamaStatus.running
                          ? `Connected · ${ollamaStatus.models.length} local model(s) ready`
                          : ollamaStatus.error || 'Ollama not running'
                        : 'Click Check Ollama to detect local models (`ollama pull llama3.2:3b`)'}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void checkOllamaStatus(ollamaUrlDraft || s.ollamaUrl).then((st) => {
                          setOllamaStatus(st);
                          if (st.running) {
                            showToast('success', `Ollama detected (${st.models.length} models).`);
                          } else {
                            showToast('warning', st.error || 'Ollama not reachable on 127.0.0.1:11434');
                          }
                        })
                      }
                    >
                      Check Ollama
                    </Button>
                  </div>
                </div>
              )}

              {(s.llmMode || 'off') === 'byok_llm' && (
                <div className="space-y-2 rounded-md border border-border bg-surface p-3.5">
                  <label htmlFor="byok-llm-provider" className="text-xs font-medium text-muted">
                    BYOK Cloud LLM Provider (uses encrypted key saved above)
                  </label>
                  <select
                    id="byok-llm-provider"
                    value={s.byokLlmProvider || 'openai'}
                    onChange={(e) =>
                      void updateSettings({ byokLlmProvider: e.target.value as ByokLlmProvider })
                    }
                    className="w-full rounded-md border border-border-input bg-bg px-3 py-1.5 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <option value="openai">OpenAI GPT-4o-mini</option>
                    <option value="groq">Groq Llama 3.3 70B Versatile</option>
                    <option value="gemini">Google Gemini 2.0 Flash</option>
                  </select>
                </div>
              )}
            </div>
          </DataCard>

          <DataCard
            title="Privacy, Hardware & Idle Footprint Guardrails"
            badge={<Shield className="h-4 w-4 text-success" aria-hidden="true" />}
          >
            <ToggleSwitch
              label="Mic active only while push-to-talk is held"
              description="Releases microphone hardware handles immediately when you release your hotkey."
              checked={s.micOnlyWhileHolding}
              onCheckedChange={(v) => void updateSettings({ micOnlyWhileHolding: v })}
            />
            <ToggleSwitch
              label="Suspend idle overlay renderer (<120MB RAM target)"
              description="Tears down background pill WebContents after idle timeout so CPU stays near 0%."
              checked={s.suspendOverlayWhenIdle}
              onCheckedChange={(v) => void updateSettings({ suspendOverlayWhenIdle: v })}
            />
            <ToggleSwitch
              label="Post-paste dictionary auto-learn watcher"
              description="Detects manual spelling fixes shortly after dictation and adds custom terms automatically."
              checked={s.autoLearnDictionary}
              onCheckedChange={(v) => void updateSettings({ autoLearnDictionary: v })}
            />
            <ToggleSwitch
              label="WASAPI system audio loopback for Notetaker"
              description="Mix desktop speaker audio with microphone in local Notetaker recordings without any call bot."
              checked={s.wasapiLoopbackEnabled}
              onCheckedChange={(v) => void updateSettings({ wasapiLoopbackEnabled: v })}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 mt-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Trash2 className="h-3.5 w-3.5 text-danger" />}
                  onClick={() => void clearAllHistory()}
                >
                  Clear all local history
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Sparkles className="h-3.5 w-3.5 text-accent" />}
                  onClick={() => void handleCheckClipboardAutoLearn()}
                >
                  Check clipboard corrections
                </Button>
              </div>
              <Button variant="ghost" size="sm" onClick={() => void resetDemoData()}>
                Reset local demo state
              </Button>
            </div>
          </DataCard>

          <DataCard
            title="Cross-Device & Team E2EE Sync (Zero Server)"
            subtitle="Sync encrypted Dictionary, Snippets, Styles & Scratchpad across Windows, macOS, Linux, and iOS/Android via iCloud Drive, OneDrive, Dropbox, Syncthing, or WebDAV"
            badge={<FolderSync className="h-4 w-4 text-accent" aria-hidden="true" />}
          >
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="sync-mode-select" className="text-xs font-medium text-muted">
                    Sync transport
                  </label>
                  <select
                    id="sync-mode-select"
                    value={syncConfig?.mode || 'off'}
                    onChange={(e) =>
                      void configureSync({ mode: e.target.value as SyncMode }).then(setSyncConfig)
                    }
                    className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <option value="off">Off (Device-only SQLite)</option>
                    <option value="folder">Shared Folder (iCloud / OneDrive / Dropbox / Syncthing)</option>
                    <option value="webdav">Custom WebDAV / Private HTTP URL</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="sync-passphrase" className="text-xs font-medium text-muted">
                    E2EE Sync Passphrase {syncConfig?.passphraseStored ? '(Stored via OS Vault)' : '(PBKDF2 + AES-256-GCM)'}
                  </label>
                  <input
                    id="sync-passphrase"
                    type="password"
                    placeholder="Min 6 characters..."
                    value={syncPassphrase}
                    onChange={(e) => setSyncPassphrase(e.target.value)}
                    className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                  />
                </div>
              </div>

              {syncConfig?.mode === 'folder' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface p-3 text-xs">
                  <span className="truncate font-mono text-text">
                    Folder: {syncConfig.folderPath || 'Not chosen yet'}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      void pickSyncFolder().then((cfg) => {
                        if (cfg) setSyncConfig(cfg);
                      })
                    }
                  >
                    Choose Sync Folder
                  </Button>
                </div>
              )}

              {syncConfig?.mode === 'webdav' && (
                <div className="space-y-1">
                  <label htmlFor="sync-webdav-url" className="text-xs font-medium text-muted">
                    WebDAV / HTTP Bundle URL
                  </label>
                  <input
                    id="sync-webdav-url"
                    type="url"
                    placeholder="https://cloud.example.com/remote.php/dav/files/user/relayspeak-sync.rpack.enc"
                    value={syncEndpointInput}
                    onChange={(e) => setSyncEndpointInput(e.target.value)}
                    className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
                  />
                </div>
              )}

              <ToggleSwitch
                label="Include dictation & meeting history in encrypted sync"
                description="Off by default so only Dictionary, Snippets, Styles & Scratchpad sync across devices."
                checked={Boolean(syncConfig?.syncHistory)}
                onCheckedChange={(v) =>
                  void configureSync({ syncHistory: v }).then(setSyncConfig)
                }
              />

              {syncError && <StatusBanner variant="error" message={syncError} compact />}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={async () => {
                      setSyncError(null);
                      try {
                        const saved = await configureSync({
                          passphrase: syncPassphrase || undefined,
                          endpointUrl: syncConfig?.mode === 'webdav' ? syncEndpointInput : undefined,
                        });
                        setSyncConfig(saved);
                        setSyncPassphrase('');
                        const synced = await runSyncNow();
                        setSyncConfig(synced);
                      } catch (err) {
                        setSyncError(err instanceof Error ? err.message : 'Sync failed');
                      }
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Save &amp; Sync Now
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Download className="h-3.5 w-3.5" />}
                    onClick={() => void exportTeamPack(syncPassphrase)}
                  >
                    Export Team Pack
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Upload className="h-3.5 w-3.5" />}
                    onClick={() => void importTeamPack(syncPassphrase)}
                  >
                    Import Team Pack
                  </Button>
                </div>
                <span className="text-xs text-muted">
                  {syncConfig?.lastSyncedAt
                    ? `Last synced: ${new Date(syncConfig.lastSyncedAt).toLocaleString()}`
                    : 'Not synced yet'}
                </span>
              </div>
            </div>
          </DataCard>

          <DataCard
            title="Experimental & Runtime"
            subtitle="Preview capabilities and inline rewrite controls"
            badge={<Cpu className="h-4 w-4 text-muted" aria-hidden="true" />}
          >
            <ToggleSwitch
              label="Command Mode (Beta)"
              description={`Highlight text anywhere and hold ${s.commandModeKeys} to rewrite inline via voice.`}
              checked={s.commandModeEnabled}
              onCheckedChange={(v) => void updateSettings({ commandModeEnabled: v })}
            />
          </DataCard>
        </div>
      )}
    </div>
  );
}
