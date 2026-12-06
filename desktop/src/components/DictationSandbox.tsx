import { useEffect, useRef, useState } from 'react';
import { Lock, Mic, Sparkles, Square, Terminal } from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { buildStreamingChunks } from '../services/textProcessor';
import { Button } from './ui/Button';
import type { DictationMode } from '../types/domain';

const TARGET_APPS = [
  'Slack.exe',
  'Outlook.exe',
  'Code.exe',
  'Cursor.exe',
  'WindowsTerminal.exe',
  'Notion.exe',
  'ElevatedAdminApp.exe (Admin)',
];

const SAMPLE_UTTERANCE =
  'hey team uh let us ship the windows onboarding flow with Supabase RLS and WASAPI loopback before friday';

export interface DictationSandboxProps {
  compact?: boolean;
  onDictated?: (text: string) => void;
}

export function DictationSandbox({ compact = false, onDictated }: DictationSandboxProps) {
  const { data, relayBarState, setRelayBarState, runDictation } = useAppState();
  const [targetApp, setTargetApp] = useState('Slack.exe');
  const [speechDraft, setSpeechDraft] = useState(SAMPLE_UTTERANCE);
  const [outputText, setOutputText] = useState(
    'Welcome aboard. Highlight any sentence here and click Run Command Mode to rewrite it hands-free.'
  );
  const [recordingMode, setRecordingMode] = useState<DictationMode>('dictation');
  const [streamingPreview, setStreamingPreview] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const streamTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (streamTimerRef.current !== null) {
        window.clearInterval(streamTimerRef.current);
      }
    };
  }, []);

  if (!data) return null;

  const isListening =
    relayBarState === 'listening-waveform' || relayBarState === 'command-mode';

  const stopStreamingPreview = () => {
    if (streamTimerRef.current !== null) {
      window.clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
    setStreamingPreview('');
  };

  const startCapture = (mode: DictationMode) => {
    setRecordingMode(mode);
    setRelayBarState(mode === 'command' ? 'command-mode' : 'listening-waveform');
    if (data.settings.streamingInsertEnabled && speechDraft.trim()) {
      const chunks = buildStreamingChunks(speechDraft, 4);
      let idx = 0;
      if (chunks.length > 0) setStreamingPreview(chunks[0]);
      if (streamTimerRef.current !== null) window.clearInterval(streamTimerRef.current);
      streamTimerRef.current = window.setInterval(() => {
        idx += 1;
        if (idx >= chunks.length) {
          if (streamTimerRef.current !== null) window.clearInterval(streamTimerRef.current);
          streamTimerRef.current = null;
          return;
        }
        setStreamingPreview(chunks[idx]);
      }, 90);
    }
  };

  const stopAndProcess = async (simulateDrop = false) => {
    stopStreamingPreview();
    const el = textareaRef.current;
    const selected =
      el && el.selectionStart !== el.selectionEnd
        ? el.value.slice(el.selectionStart, el.selectionEnd)
        : '';

    const raw =
      recordingMode === 'command' && !speechDraft.trim()
        ? 'make this shorter and friendlier'
        : speechDraft;

    const result = await runDictation({
      rawText: raw,
      mode: recordingMode,
      targetAppProcess: targetApp,
      selectedText: selected,
      simulateDrop,
    });

    if (!result) return;

    if (recordingMode === 'command' && el && el.selectionStart !== el.selectionEnd) {
      const next =
        el.value.slice(0, el.selectionStart) +
        result +
        el.value.slice(el.selectionEnd);
      setOutputText(next);
    } else {
      setOutputText((prev) => (prev ? `${prev}\n\n${result}` : result));
    }
    onDictated?.(result);
  };

  const engineBadge =
    data.settings.sttEngine === 'local_whisper'
      ? `Local (${data.settings.localModelId})`
      : data.settings.sttEngine === 'byok_cloud'
      ? `BYOK (${(data.settings.byokProvider || 'openai').toUpperCase()})`
      : 'Managed Cloud';

  return (
    <section
      aria-label="Live dictation test area"
      className="rounded-lg border border-border bg-bg p-4 shadow-card space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-muted" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-text">
            {compact ? 'Try Hotkey & Dictation' : 'Active Window Dictation Simulator'}
          </h3>
          <span className="inline-flex items-center gap-1 rounded-pill border border-border bg-surface px-2 py-0.5 text-xs text-muted">
            <Lock className="h-3 w-3 text-success" aria-hidden="true" />
            {engineBadge}
          </span>
        </div>
        <label className="flex items-center gap-2 text-xs text-muted">
          <span>Target app:</span>
          <select
            aria-label="Simulated target Windows app"
            value={targetApp}
            onChange={(e) => setTargetApp(e.target.value)}
            className="rounded-md border border-border-input bg-bg px-2 py-1 text-xs text-text focus-visible:outline-2 focus-visible:outline-accent"
          >
            {TARGET_APPS.map((app) => (
              <option key={app} value={app}>
                {app}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="spoken-input" className="text-xs font-medium text-muted">
          Spoken audio transcript / command cue (try &quot;send booking link&quot; for a Snippet)
        </label>
        <input
          id="spoken-input"
          type="text"
          value={speechDraft}
          onChange={(e) => setSpeechDraft(e.target.value)}
          className="w-full rounded-md border border-border-input bg-bg px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!isListening ? (
          <>
            <Button
              variant="primary"
              size="sm"
              icon={<Mic className="h-3.5 w-3.5" />}
              onClick={() => startCapture('dictation')}
            >
              Hold / Start Dictation ({data.settings.pushToTalkKeys})
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Sparkles className="h-3.5 w-3.5" />}
              disabled={!data.settings.commandModeEnabled}
              onClick={() => startCapture('command')}
            >
              Command Mode ({data.settings.commandModeKeys})
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="danger"
              size="sm"
              icon={<Square className="h-3.5 w-3.5" />}
              onClick={() => void stopAndProcess(false)}
            >
              Release & Insert
            </Button>
            {!compact && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void stopAndProcess(true)}
              >
                Simulate Dropped Capture
              </Button>
            )}
          </>
        )}
      </div>

      {streamingPreview && (
        <div
          aria-live="polite"
          className="rounded-md border border-border bg-surface-subtle px-3 py-2 text-xs text-text"
        >
          <span className="font-semibold text-muted">Live stream: </span>
          {streamingPreview}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="target-editor" className="text-xs font-medium text-muted">
          Target text field (highlight text here before running Command Mode)
        </label>
        <textarea
          ref={textareaRef}
          id="target-editor"
          rows={compact ? 3 : 4}
          value={outputText}
          onChange={(e) => setOutputText(e.target.value)}
          className="w-full rounded-md border border-border-input bg-surface px-3 py-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent"
        />
      </div>
    </section>
  );
}
