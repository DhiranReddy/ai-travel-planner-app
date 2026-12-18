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

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    const first = panelRef.current?.querySelector<HTMLElement>('input, textarea, select, button:not([data-modal-close])');
    (first ?? panelRef.current)?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [open, onClose]);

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
        <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-6">
          <div>
            <h2 id={titleId} className="text-lg font-medium text-neutral-950">{title}</h2>
            {description && <div className="mt-1 text-sm leading-6 text-neutral-500">{description}</div>}
          </div>
          {dismissible && (
            <button type="button" data-modal-close onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-neutral-500 hover:bg-fog hover:text-ink">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {children && <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">{children}</div>}
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-white px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
