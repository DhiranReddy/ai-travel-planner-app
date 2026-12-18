'use client';

import { useState } from 'react';

interface CollapseProps {
  open: boolean;
  children: React.ReactNode;
  id?: string;
  className?: string;
  /** Don't render the content until it is first opened (for heavy panels). */
  lazy?: boolean;
}

/**
 * Expands and collapses to the content's natural height. Animating grid rows
 * between 0fr and 1fr needs no measuring, unlike animating `height`.
 * Closed content is `inert`, so it can't be tabbed into while hidden.
 */
export function Collapse({ open, children, id, className = '', lazy = false }: CollapseProps) {
  const [hasOpened, setHasOpened] = useState(open);
  if (open && !hasOpened) setHasOpened(true);

  return (
    <div
      id={id}
      inert={!open}
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
        open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
      } ${className}`}
    >
      <div className="min-h-0 overflow-hidden">{!lazy || hasOpened ? children : null}</div>
    </div>
  );
}
