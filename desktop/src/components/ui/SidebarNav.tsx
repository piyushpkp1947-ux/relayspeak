import type { ReactNode } from 'react';

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: string | number;
}

export interface SidebarNavProps {
  items: NavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  collapsed?: boolean;
  header?: ReactNode;
  footer?: ReactNode;
}

export function SidebarNav({
  items,
  activeId,
  onSelect,
  collapsed = false,
  header,
  footer,
}: SidebarNavProps) {
  return (
    <aside
      className={[
        'sticky top-0 flex h-screen flex-col justify-between overflow-y-auto border-r border-border bg-surface p-3 shrink-0',
        collapsed ? 'w-[68px]' : 'w-[232px]',
      ].join(' ')}
    >
      <div className="space-y-4">
        {header && <div className="px-2 py-1">{header}</div>}
        <nav aria-label="Main navigation" className="space-y-1">
          {items.map((item) => {
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label : undefined}
                className={[
                  'flex w-full items-center justify-between rounded-md h-9 px-2.5 text-sm font-medium transition',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer',
                  active
                    ? 'bg-surface-subtle text-text font-semibold'
                    : 'text-muted hover:bg-bg hover:text-text',
                ].join(' ')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="shrink-0 [&>svg]:h-[18px] [&>svg]:w-[18px]" aria-hidden="true">
                    {item.icon}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.badge !== undefined && (
                  <span className="rounded-pill bg-bg border border-border px-2 py-0.5 text-xs text-muted">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
      {footer && <div className="pt-3 border-t border-border">{footer}</div>}
    </aside>
  );
}
