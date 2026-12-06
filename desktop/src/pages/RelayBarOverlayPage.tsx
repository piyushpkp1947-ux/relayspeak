import { useState } from 'react';
import { FloatingStatusBar, type RelayBarState } from '../components/ui/FloatingStatusBar';

export function RelayBarOverlayPage() {
  const [state, setState] = useState<RelayBarState>('listening-waveform');

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-transparent p-4">
      <FloatingStatusBar
        state={state}
        level={74}
        onStart={() => setState('listening-waveform')}
        onStop={() => setState('processing')}
        onCancel={() => setState('idle')}
      />
      <div className="flex flex-wrap justify-center gap-1.5 rounded-lg border border-border bg-bg p-2 shadow-card">
        {(
          ['idle', 'listening-waveform', 'command-mode', 'processing', 'quota-warning', 'error'] as RelayBarState[]
        ).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setState(s)}
            className="rounded-sm border border-border bg-surface px-2 py-1 text-xs text-text hover:bg-surface-subtle cursor-pointer"
          >
            {s}
          </button>
        ))}
      </div>
    </main>
  );
}
