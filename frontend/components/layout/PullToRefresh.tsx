'use client';

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { RefreshCw } from 'lucide-react';

const TRIGGER = 64; // px of pull (after resistance) that refreshes
const MAX = 96;

/** The nearest ancestor that scrolls vertically, or null when the page itself scrolls. */
function scroller(el: Element | null): Element | null {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const { overflowY } = getComputedStyle(n);
    if ((overflowY === 'auto' || overflowY === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return null;
}

/**
 * Pull down at the top of a screen to reload what it shows, as in a native app.
 * Phones only; it refetches the queries on screen rather than reloading the page.
 * Skipped inside fields, dialogs and anything marked data-no-pull (the assistant chat).
 */
export function PullToRefresh() {
  const queryClient = useQueryClient();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const pullRef = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    const phone = window.matchMedia('(max-width: 767px)');
    const set = (v: number) => { pullRef.current = v; setPull(v); };

    const onStart = (e: TouchEvent) => {
      start.current = null;
      if (!phone.matches || busy.current || e.touches.length !== 1) return;
      const target = e.target as Element;
      if (target.closest('input, textarea, select, [contenteditable], [role="dialog"], [data-no-pull]')) return;
      if (document.querySelector('[role="dialog"]')) return;
      const box = scroller(target);
      if (window.scrollY > 0 || (box && box.scrollTop > 0)) return;
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };

    const onMove = (e: TouchEvent) => {
      if (!start.current) return;
      const dx = e.touches[0].clientX - start.current.x;
      const dy = e.touches[0].clientY - start.current.y;
      // Sideways swipes (photo rails, the edge-swipe back) are not pulls.
      if (pullRef.current === 0 && Math.abs(dx) > Math.abs(dy)) { start.current = null; return; }
      setDragging(true);
      set(dy > 0 ? Math.min(MAX, dy * 0.5) : 0);
    };

    const onEnd = async () => {
      const reached = pullRef.current >= TRIGGER;
      start.current = null;
      setDragging(false);
      if (!reached) { set(0); return; }
      busy.current = true;
      setRefreshing(true);
      set(TRIGGER);
      if (Capacitor.isPluginAvailable('Haptics')) void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
      try {
        // Keep the spinner up briefly so a fast refetch still reads as a refresh.
        await Promise.all([queryClient.refetchQueries({ type: 'active' }), new Promise((r) => setTimeout(r, 500))]);
      } finally {
        busy.current = false;
        setRefreshing(false);
        set(0);
      }
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: true });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onEnd);
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
    };
  }, [queryClient]);

  if (!pull && !refreshing) return null;
  const progress = Math.min(1, pull / TRIGGER);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-50 flex justify-center md:hidden"
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 8px)', transform: `translateY(${pull - 8}px)`, transition: dragging ? 'none' : 'transform 200ms ease-out' }}
    >
      <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-ink shadow-[0_6px_18px_-6px_rgba(17,17,17,0.35)]" style={{ opacity: Math.max(progress, refreshing ? 1 : 0) }}>
        <RefreshCw
          className={`h-[18px] w-[18px] ${refreshing ? 'animate-spin' : ''}`}
          style={refreshing ? undefined : { transform: `rotate(${progress * 270}deg)` }}
          aria-hidden
        />
        {refreshing && <span className="sr-only">Refreshing</span>}
      </span>
    </div>
  );
}
