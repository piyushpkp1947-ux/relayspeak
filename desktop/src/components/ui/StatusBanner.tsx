import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import type { ReactNode } from 'react';

export type BannerVariant = 'info' | 'success' | 'warning' | 'error';

export interface StatusBannerProps {
  variant?: BannerVariant;
  title?: string;
  message: string;
  action?: ReactNode;
  onDismiss?: () => void;
  compact?: boolean;
}

const STYLES: Record<BannerVariant, { border: string; iconColor: string; role: 'status' | 'alert' }> = {
  info: { border: 'border-l-accent', iconColor: 'text-accent', role: 'status' },
  success: { border: 'border-l-success', iconColor: 'text-success', role: 'status' },
  warning: { border: 'border-l-warning', iconColor: 'text-warning', role: 'alert' },
  error: { border: 'border-l-danger', iconColor: 'text-danger', role: 'alert' },
};

const ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: TriangleAlert,
  error: AlertCircle,
};

export function StatusBanner({
  variant = 'info',
  title,
  message,
  action,
  onDismiss,
  compact = false,
}: StatusBannerProps) {
  const cfg = STYLES[variant];
  const Icon = ICONS[variant];

  return (
    <div
      role={cfg.role}
      className={[
        'flex items-start justify-between gap-3 rounded-md border border-border border-l-4 bg-surface',
        cfg.border,
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm',
      ].join(' ')}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${cfg.iconColor}`} aria-hidden="true" />
        <div className="min-w-0">
          {title && <p className="font-semibold text-text">{title}</p>}
          <p className="text-muted">{message}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {action}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notice"
            className="rounded-sm p-1 text-muted hover:text-text hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-accent cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
