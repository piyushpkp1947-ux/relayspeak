import { Check, Loader2, Mic, Sparkles, TriangleAlert, X } from 'lucide-react';
import { AudioLevelMeter } from './AudioLevelMeter';

export type RelayBarState =
  | 'hidden'
  | 'idle'
  | 'listening-waveform'
  | 'processing'
  | 'command-mode'
  | 'error'
  | 'quota-warning';

export interface FloatingStatusBarProps {
  state: RelayBarState;
  variant?: 'compact-pill' | 'expanded-dock';
  level?: number;
  message?: string;
  onStart?: () => void;
  onStop?: () => void;
  onCancel?: () => void;
}

export function FloatingStatusBar({
  state,
  variant = 'compact-pill',
  level = 64,
  message,
  onStart,
  onStop,
  onCancel,
}: FloatingStatusBarProps) {
  if (state === 'hidden') {
    return (
      <div className="inline-flex items-center gap-2 rounded-pill border border-dashed border-border-input px-3 py-1.5 text-xs text-muted">
        <span>Relay Bar hidden (hold shortcut to wake)</span>
      </div>
    );
  }

  const isExpanded = variant === 'expanded-dock';
  const minWidth = isExpanded ? 'min-w-[280px] h-12 px-3' : 'min-w-[196px] h-[42px] px-2.5';

  return (
    <div
      role="region"
      aria-label="Floating dictation status bar"
      className={[
        'inline-flex max-w-[300px] overflow-hidden items-center justify-between gap-3 rounded-pill border border-overlay-border bg-overlay-bg text-overlay-text shadow-overlay',
        minWidth,
      ].join(' ')}
    >
      {(state === 'listening-waveform' || state === 'command-mode') && (
        <>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel dictation"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-overlay-surface text-overlay-text hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-overlay-text cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            {state === 'command-mode' && (
              <span className="inline-flex items-center gap-1 rounded-pill bg-overlay-surface px-2 py-0.5 text-xs font-medium text-overlay-text shrink-0">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Cmd
              </span>
            )}
            <AudioLevelMeter level={level} variant="waveform-pill" state="normal" />
          </div>

          <button
            type="button"
            onClick={onStop}
            aria-label="Finish dictation"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-overlay-text text-overlay-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-overlay-text cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </>
      )}

      {state === 'idle' && (
        <>
          <button
            type="button"
            onClick={onStart}
            className="inline-flex items-center gap-2 rounded-pill px-2 py-1 text-xs font-medium text-overlay-text hover:bg-overlay-surface focus-visible:outline-2 focus-visible:outline-overlay-text cursor-pointer"
          >
            <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isExpanded ? 'Ready — Ctrl+Win' : 'Ready'}</span>
            <span className="sr-only"> (Start dictation)</span>
          </button>
          <span className="text-xs text-overlay-muted pr-1">Idle</span>
        </>
      )}

      {state === 'processing' && (
        <div className="flex w-full items-center justify-center gap-2 px-2 text-xs font-medium text-overlay-text">
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
          <span>{message || 'Cleaning & inserting...'}</span>
        </div>
      )}

      {(state === 'error' || state === 'quota-warning') && (
        <div className="flex w-full items-center justify-between gap-2 px-1 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <TriangleAlert className="h-3.5 w-3.5 text-overlay-text shrink-0" aria-hidden="true" />
            <span className="truncate text-overlay-text">
              {message || (state === 'quota-warning' ? 'Weekly free limit reached' : 'Mic unavailable')}
            </span>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Dismiss status"
              className="rounded-pill p-1 text-overlay-muted hover:text-overlay-text focus-visible:outline-2 focus-visible:outline-overlay-text cursor-pointer"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
