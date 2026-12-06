import { useEffect, useState } from 'react';
import { Keyboard, TriangleAlert } from 'lucide-react';

const SINGLE_ALLOWED_KEY_RX = /^(F([1-9]|1[0-2])|Pause|Insert|ScrollLock)$/i;

export interface KeycapShortcutRecorderProps {
  label: string;
  value: string;
  onChange: (combo: string) => void;
  conflictMessage?: string;
  disabled?: boolean;
  presets?: string[];
}

export function KeycapShortcutRecorder({
  label,
  value,
  onChange,
  conflictMessage,
  disabled = false,
  presets,
}: KeycapShortcutRecorderProps) {
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    if (!capturing) return;

    function handleKeyDown(e: KeyboardEvent) {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setCapturing(false);
        return;
      }

      const parts: string[] = [];
      if (e.ctrlKey) parts.push('Ctrl');
      if (e.metaKey) parts.push('Win');
      if (e.altKey) parts.push('Alt');
      if (e.shiftKey) parts.push('Shift');

      const rawKey = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      if (!['Control', 'Meta', 'Alt', 'Shift'].includes(e.key)) {
        parts.push(rawKey);
      }

      const isSingleSpecial = parts.length === 1 && SINGLE_ALLOWED_KEY_RX.test(parts[0]);
      if (parts.length >= 2 || isSingleSpecial) {
        onChange(parts.join('+'));
        setCapturing(false);
      }
    }

    function handleMouseDown(e: MouseEvent) {
      // Allow binding extra mouse buttons (Mouse3 middle, Mouse4 XButton1, Mouse5 XButton2)
      const mouseMap: Record<number, string> = {
        1: 'Mouse3',
        3: 'Mouse4',
        4: 'Mouse5',
      };
      const btnName = mouseMap[e.button];
      if (!btnName) return;
      e.preventDefault();
      e.stopPropagation();
      const mods: string[] = [];
      if (e.ctrlKey) mods.push('Ctrl');
      if (e.metaKey) mods.push('Win');
      if (e.altKey) mods.push('Alt');
      if (e.shiftKey) mods.push('Shift');
      onChange([...mods, btnName].join('+'));
      setCapturing(false);
    }

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('mousedown', handleMouseDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('mousedown', handleMouseDown, true);
    };
  }, [capturing, onChange]);

  const keys = value.split('+').filter(Boolean);
  const borderClass = conflictMessage
    ? 'border-danger'
    : capturing
    ? 'border-accent ring-2 ring-accent/20'
    : 'border-border-input';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium text-text">{label}</span>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setCapturing((prev) => !prev)}
          aria-live="polite"
          className={[
            'inline-flex min-h-[42px] items-center gap-2 rounded-md border bg-bg px-3 py-1.5 text-sm transition',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
            'disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
            borderClass,
          ].join(' ')}
        >
          <Keyboard className="h-4 w-4 text-muted shrink-0" aria-hidden="true" />
          {capturing ? (
            <span className="text-xs font-medium text-text">
              Press combo, F1-F12, or Mouse4/5 (Esc cancels)...
            </span>
          ) : (
            <span className="flex items-center gap-1">
              {keys.map((k, i) => (
                <kbd
                  key={`${k}-${i}`}
                  className="rounded-sm border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-xs font-medium text-text"
                >
                  {k}
                </kbd>
              ))}
            </span>
          )}
        </button>
      </div>
      {presets && presets.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-1">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={disabled}
              onClick={() => onChange(preset)}
              aria-label={`Set ${label} shortcut to ${preset}`}
              className={[
                'rounded-sm border px-1.5 py-0.5 font-mono text-xs cursor-pointer',
                value === preset
                  ? 'border-accent bg-accent text-on-accent'
                  : 'border-border bg-surface text-muted hover:text-text',
              ].join(' ')}
            >
              {preset}
            </button>
          ))}
        </div>
      )}
      {conflictMessage && (
        <p className="flex items-center justify-end gap-1 text-xs text-danger">
          <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{conflictMessage}</span>
        </p>
      )}
    </div>
  );
}
