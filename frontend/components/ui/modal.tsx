'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { usePresence } from '@/lib/use-presence';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  /** Buttons pinned to the bottom of the dialog. */
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** False for a step that has to be finished: no close button, Escape or backdrop close. */
  dismissible?: boolean;
}

const WIDTHS = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' };
const noop = () => {};

/**
 * The one dialog shell: rendered into <body> so no transformed ancestor can clip
 * the overlay, closes on Escape or a backdrop click, and returns focus on close.
 */
export function Modal({ open, onClose: requestClose, title, description, children, footer, size = 'md', dismissible = true }: ModalProps) {
  const onClose = dismissible ? requestClose : noop;
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Stays rendered briefly after closing so the dialog can animate out.
  const { mounted, closing } = usePresence(open);
  // Callers often pass an inline onClose. Read it through a ref so a re-render (every
  // keystroke in a field) does not re-run the effect below and steal focus back.
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    // On touch screens, focusing a field would throw the keyboard up over a sheet the
    // person has not read yet; focus the sheet itself and let them tap a field.
    const touch = window.matchMedia('(pointer: coarse)').matches;
    const first = touch ? null : panelRef.current?.querySelector<HTMLElement>('input, textarea, select, button:not([data-modal-close])');
    (first ?? panelRef.current)?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-[60] flex items-end justify-center bg-forest/40 p-0 backdrop-blur-sm sm:items-center sm:p-4 ${closing ? 'pointer-events-none animate-overlay-out' : 'animate-overlay-in'}`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-[92vh] w-full ${WIDTHS[size]} flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl outline-none sm:rounded-3xl ${
          closing ? 'animate-sheet-out sm:animate-pop-out' : 'animate-sheet-in sm:animate-pop-in'
        }`}
      >
        <div aria-hidden className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-neutral-300 sm:hidden" />
        <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-3 sm:px-6 sm:pt-6">
          <div>
            <h2 id={titleId} className="text-[19px] font-semibold text-neutral-950 sm:text-lg sm:font-medium">{title}</h2>
            {description && <div className="mt-1 text-sm leading-6 text-neutral-500">{description}</div>}
          </div>
          {dismissible && (
            <button type="button" data-modal-close onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-full bg-fog text-neutral-600 hover:text-ink sm:mr-0 sm:mt-0 sm:h-8 sm:w-8 sm:bg-transparent">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {children && <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 ${footer ? '' : 'pb-[max(1rem,env(safe-area-inset-bottom))]'}`}>{children}</div>}
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 max-sm:[&>*]:h-12 max-sm:[&>*]:flex-1 max-sm:[&>*]:justify-center sm:px-6 sm:py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
