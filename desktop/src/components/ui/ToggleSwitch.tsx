import * as Switch from '@radix-ui/react-switch';
import { Lock } from 'lucide-react';
import { useId } from 'react';

export interface ToggleSwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  proGated?: boolean;
  disabled?: boolean;
  saving?: boolean;
}

export function ToggleSwitch({
  label,
  description,
  checked,
  onCheckedChange,
  proGated = false,
  disabled = false,
  saving = false,
}: ToggleSwitchProps) {
  const id = useId();
  const isDisabled = disabled || proGated || saving;

  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <div className="space-y-0.5 min-w-0">
        <div className="flex items-center gap-2">
          <label
            htmlFor={id}
            className="text-sm font-medium text-text cursor-pointer"
          >
            {label}
          </label>
          {proGated && (
            <span className="inline-flex items-center gap-1 rounded-pill border border-border bg-surface px-2 py-0.5 text-xs font-medium text-muted">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Pro
            </span>
          )}
          {saving && <span className="text-xs text-muted">Saving...</span>}
        </div>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>

      <Switch.Root
        id={id}
        checked={checked}
        disabled={isDisabled}
        onCheckedChange={onCheckedChange}
        className={[
          'relative inline-flex h-[22px] w-10 shrink-0 items-center rounded-pill border transition-colors',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
          'disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
          checked
            ? 'bg-accent border-accent'
            : 'bg-surface-subtle border-border-input',
        ].join(' ')}
      >
        <Switch.Thumb
          className={[
            'block h-4 w-4 rounded-pill transition-transform',
            checked ? 'translate-x-[20px] bg-on-accent' : 'translate-x-[2px] bg-text',
          ].join(' ')}
        />
      </Switch.Root>
    </div>
  );
}
