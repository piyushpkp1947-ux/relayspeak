import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';

export interface ModalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md';
  children: ReactNode;
  footer?: ReactNode;
}

export function ModalDialog({
  open,
  onOpenChange,
  title,
  description,
  size = 'md',
  children,
  footer,
}: ModalDialogProps) {
  const widthClass = size === 'sm' ? 'max-w-[420px]' : 'max-w-[540px]';

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/45" />
        <Dialog.Content
          className={[
            'fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2',
            'rounded-lg border border-border bg-bg p-6 shadow-pop space-y-4',
            'focus-visible:outline-none',
            widthClass,
          ].join(' ')}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Dialog.Title className="text-lg font-semibold text-text">
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description className="text-sm text-muted">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close dialog"
                className="rounded-sm p-1 text-muted hover:text-text hover:bg-surface focus-visible:outline-2 focus-visible:outline-accent cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>
          <div>{children}</div>
          {footer && <div className="flex items-center justify-end gap-2 pt-2">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
