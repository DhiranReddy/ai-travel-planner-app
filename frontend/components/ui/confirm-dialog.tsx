'use client';

import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal } from './modal';

export interface ConfirmOptions {
  title: string;
  description?: React.ReactNode;
  /** Label of the button that goes ahead, e.g. "Delete photo". */
  confirmLabel: string;
  /** Label of the button that backs out. Defaults to "Cancel". */
  cancelLabel?: string;
  /** Red confirm button for deleting or removing things. */
  destructive?: boolean;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

/**
 * Replaces window.confirm with the app's own dialog:
 * `if (!(await confirm({ title, confirmLabel }))) return;`
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  // `options` outlives `open` so the dialog keeps its text while it animates out.
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<Confirm>((next) => {
    resolver.current?.(false);
    setOptions(next);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const settle = useCallback((value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setOpen(false);
  }, []);

  const close = useCallback(() => settle(false), [settle]);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal
        open={open}
        onClose={close}
        title={options?.title ?? ''}
        description={options?.description}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={close}
              className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-fog hover:text-neutral-950"
            >
              {options?.cancelLabel ?? 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => settle(true)}
              className={`rounded-full px-5 py-2.5 text-sm font-medium text-white transition-colors ${
                options?.destructive ? 'bg-red-700 hover:bg-red-800' : 'bg-signal hover:bg-signal-hover'
              }`}
            >
              {options?.confirmLabel}
            </button>
          </>
        }
      />
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): Confirm {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm must be used inside ConfirmProvider');
  return confirm;
}
