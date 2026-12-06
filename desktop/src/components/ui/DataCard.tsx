import type { ReactNode } from 'react';

export type DataCardVariant = 'kpi' | 'transcript-entry' | 'meeting-entry' | 'style-card';

export interface DataCardProps {
  variant?: DataCardVariant;
  title: string;
  headingLevel?: 'h2' | 'h3';
  subtitle?: string;
  badge?: ReactNode;
  selected?: boolean;
  actions?: ReactNode;
  children?: ReactNode;
}

export function DataCard({
  variant = 'transcript-entry',
  title,
  headingLevel = 'h2',
  subtitle,
  badge,
  selected = false,
  actions,
  children,
}: DataCardProps) {
  const surfaceClass = variant === 'kpi' ? 'bg-surface' : 'bg-bg';
  const Heading = headingLevel;

  return (
    <section
      className={[
        'rounded-lg border p-4 shadow-card transition space-y-3',
        surfaceClass,
        selected ? 'border-accent ring-1 ring-accent' : 'border-border hover:border-border-input',
      ].join(' ')}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Heading className="text-sm font-semibold text-text truncate">{title}</Heading>
            {badge}
          </div>
          {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
      </div>
      {children && <div>{children}</div>}
    </section>
  );
}
