import { useEffect, useState } from 'react';
import { FloatingStatusBar, type RelayBarState } from '../components/ui/FloatingStatusBar';

export function RelayBarOverlayPage() {
  const isDebugPreview = new URLSearchParams(window.location.search).get('screen') === 'S05';
  const [state, setState] = useState<RelayBarState>(isDebugPreview ? 'listening-waveform' : 'idle');
  const [level, setLevel] = useState<number>(64);
  const [message, setMessage] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!isDebugPreview) {
      document.documentElement.style.background = 'transparent';
      document.body.style.background = 'transparent';
    }
  }, [isDebugPreview]);

  useEffect(() => {
    const bridge = (
      window as unknown as {
        desktopBridge?: {
          onOverlayState?: (cb: (payload: { state?: RelayBarState; level?: number; message?: string }) => void) => () => void;
          onNativeHotkey?: (cb: (evt: { action: string; state: string; combo: string }) => void) => () => void;
        };
      }
    ).desktopBridge;

    const unsubOverlay = bridge?.onOverlayState?.((payload) => {
      if (payload.state) setState(payload.state);
      if (typeof payload.level === 'number') setLevel(payload.level);
      setMessage(payload.message);
    });

    const unsubHotkey = bridge?.onNativeHotkey?.((evt) => {
      if (evt.state === 'down') {
        setState(evt.action === 'command' ? 'command-mode' : 'listening-waveform');
        setMessage(`Listening (${evt.combo})...`);
      }
    });

    return () => {
      unsubOverlay?.();
      unsubHotkey?.();
    };
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-transparent p-2">
      <FloatingStatusBar
        state={state}
        level={level}
        message={message}
        onStart={() => {
          setState('listening-waveform');
          void (window as unknown as { desktopBridge?: { triggerOverlayAction?: (a: string) => Promise<unknown> } }).desktopBridge?.triggerOverlayAction?.('start');
        }}
        onStop={() => {
          setState('processing');
          void (window as unknown as { desktopBridge?: { triggerOverlayAction?: (a: string) => Promise<unknown> } }).desktopBridge?.triggerOverlayAction?.('stop');
        }}
        onCancel={() => {
          setState('idle');
          void (window as unknown as { desktopBridge?: { triggerOverlayAction?: (a: string) => Promise<unknown> } }).desktopBridge?.triggerOverlayAction?.('cancel');
        }}
      />
      {isDebugPreview && (
        <div className="flex flex-wrap justify-center gap-1.5 rounded-lg border border-border bg-bg p-2 shadow-card">
          {(
            ['idle', 'listening-waveform', 'command-mode', 'processing', 'error'] as RelayBarState[]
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
      )}
    </main>
  );
}
