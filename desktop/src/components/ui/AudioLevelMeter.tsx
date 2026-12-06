import { MicOff } from 'lucide-react';

export type AudioLevelState = 'silent' | 'normal' | 'clipping' | 'mic-muted';

export interface AudioLevelMeterProps {
  level: number;
  variant?: 'horizontal-bar' | 'waveform-pill';
  state?: AudioLevelState;
}

const WAVE_RATIOS = [0.35, 0.65, 1.0, 0.8, 0.55, 0.9, 0.7, 0.45, 0.85, 0.5];

export function AudioLevelMeter({
  level,
  variant = 'horizontal-bar',
  state = 'normal',
}: AudioLevelMeterProps) {
  const clamped = state === 'mic-muted' ? 0 : Math.max(0, Math.min(100, level));

  if (variant === 'waveform-pill') {
    return (
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-label="Microphone input level"
        className="flex h-7 items-center gap-1 px-1"
      >
        {state === 'mic-muted' ? (
          <MicOff className="h-4 w-4 text-overlay-muted" aria-hidden="true" />
        ) : (
          WAVE_RATIOS.map((ratio, idx) => {
            const pct = state === 'silent' ? 18 : Math.max(20, Math.round(clamped * ratio));
            const barColor =
              state === 'clipping' ? 'bg-danger' : 'bg-overlay-text';
            return (
              <span
                key={idx}
                className={`w-0.5 rounded-pill transition-all ${barColor}`}
                style={{ height: `${Math.min(100, pct)}%` }}
                aria-hidden="true"
              />
            );
          })
        )}
      </div>
    );
  }

  const fillClass =
    state === 'clipping'
      ? 'bg-danger'
      : state === 'silent' || state === 'mic-muted'
      ? 'bg-muted'
      : 'bg-accent';

  return (
    <div className="space-y-1">
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-label="Microphone input level"
        className="h-2 w-full overflow-hidden rounded-pill bg-surface-subtle"
      >
        <div
          className={`h-full rounded-pill transition-all ${fillClass}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      <p className="text-xs text-muted">
        {state === 'mic-muted'
          ? 'Microphone muted'
          : state === 'clipping'
          ? 'Input clipping — lower mic gain'
          : state === 'silent'
          ? 'No audio detected'
          : `Input level: ${clamped}%`}
      </p>
    </div>
  );
}
