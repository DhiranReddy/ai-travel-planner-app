'use client';

import { useLayoutEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const SECTIONS = [
  { path: '', label: 'Overview' },
  { path: '/itinerary', label: 'Itinerary' },
  { path: '/expenses', label: 'Expenses' },
  { path: '/participants', label: 'People' },
  { path: '/voting', label: 'Voting' },
  { path: '/planning-tools', label: 'Tools' },
  { path: '/questionnaires', label: 'Questionnaires' },
  { path: '/photos', label: 'Photos' },
  { path: '/files', label: 'Files' },
];

/**
 * The trip's sections as one quiet, scrollable row. A single brass underline slides
 * to the current section, and the row scrolls it into view on narrow screens.
 */
export default function TripSectionNav({ tripId }: { tripId: string }) {
  const pathname = usePathname();
  const base = `/trips/${tripId}`;
  const listRef = useRef<HTMLUListElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);

  // The bar is positioned directly (no state) so moving it never re-renders the row.
  useLayoutEffect(() => {
    const list = listRef.current;
    const bar = barRef.current;
    if (!list || !bar) return;

    const place = (animate: boolean) => {
      const active = list.querySelector<HTMLElement>('a[aria-current="page"]');
      if (!active) {
        bar.style.opacity = '0';
        return;
      }
      bar.style.transitionDuration = animate ? '' : '0ms';
      bar.style.opacity = '1';
      bar.style.width = `${active.offsetWidth - 24}px`;
      bar.style.transform = `translateX(${active.offsetLeft + 12}px)`;
      // Scroll only the row (never the page) when the current tab is out of view.
      const { offsetLeft, offsetWidth } = active;
      if (offsetLeft < list.scrollLeft || offsetLeft + offsetWidth > list.scrollLeft + list.clientWidth) {
        list.scrollTo({ left: Math.max(0, offsetLeft - 16), behavior: animate ? 'smooth' : 'auto' });
      }
    };

    // First placement is instant; later ones slide.
    place(placed.current);
    placed.current = true;

    const onResize = () => place(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [pathname]);

  return (
    <nav aria-label="Trip sections" className="sticky top-14 z-20 -mx-1 bg-white/90 px-1 backdrop-blur-md md:top-0 print:hidden">
      <ul ref={listRef} className="relative flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {SECTIONS.map(({ path, label }) => {
          const href = base + path;
          const active = path ? pathname?.startsWith(href) : pathname === base;
          return (
            <li key={label} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`relative block px-3 py-3.5 text-sm transition-colors duration-200 ${
                  active ? 'font-medium text-ink' : 'text-neutral-500 hover:text-ink'
                }`}
              >
                {label}
              </Link>
            </li>
          );
        })}
        <span
          ref={barRef}
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-brass opacity-0 transition-[transform,width] duration-300 ease-out"
        />
      </ul>
    </nav>
  );
}
