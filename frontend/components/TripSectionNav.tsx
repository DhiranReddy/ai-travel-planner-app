'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Camera, ChevronDown, ClipboardList, Paperclip, Vote, Wrench, type LucideIcon } from 'lucide-react';
import { Modal } from '@/components/ui/modal';

type Section = { path: string; label: string; short?: string; icon?: LucideIcon; hint?: string };

/** The four sections people use most; on a phone these are tabs and the rest sit under More. */
const PRIMARY: Section[] = [
  { path: '', label: 'Overview' },
  { path: '/itinerary', label: 'Itinerary' },
  { path: '/expenses', label: 'Expenses' },
  { path: '/participants', label: 'People' },
];

const SECONDARY: Section[] = [
  { path: '/questionnaires', label: 'Questionnaires', short: 'Questions', icon: ClipboardList, hint: 'What everyone wants from the trip' },
  { path: '/voting', label: 'Voting', icon: Vote, hint: 'Polls for the group’s choices' },
  { path: '/planning-tools', label: 'Tools', icon: Wrench, hint: 'Weather, map and packing list' },
  { path: '/photos', label: 'Photos', icon: Camera, hint: 'Pictures from the trip' },
  { path: '/files', label: 'Files', icon: Paperclip, hint: 'Tickets, bookings and documents' },
];

const SECTIONS = [...PRIMARY, ...SECONDARY];

function isActive(pathname: string | null, base: string, path: string) {
  const href = base + path;
  return path ? !!pathname?.startsWith(href) : pathname === base;
}

/**
 * The trip's sections. On a phone: four tabs and a More sheet, so nothing hides off the
 * edge of the screen. From tablet width up: one scrollable row with a sliding underline.
 */
export default function TripSectionNav({ tripId }: { tripId: string }) {
  const pathname = usePathname();
  const base = `/trips/${tripId}`;
  const [moreOpen, setMoreOpen] = useState(false);
  const activeSecondary = SECONDARY.find(({ path }) => isActive(pathname, base, path));

  return (
    <nav
      aria-label="Trip sections"
      className="sticky top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-20 -mx-4 bg-fog/95 px-2 backdrop-blur-md md:bg-white/95 sm:-mx-6 sm:px-4 md:top-0 md:-mx-1 md:px-1 print:hidden"
    >
      <ul className="grid grid-cols-5 border-b border-line md:hidden">
        {PRIMARY.map(({ path, label }) => {
          const active = isActive(pathname, base, path);
          return (
            <li key={label}>
              <Link
                href={base + path}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-12 items-center justify-center px-1 text-[13px] ${active ? 'font-medium text-ink' : 'text-neutral-500'}`}
              >
                {label}
                {active && <span aria-hidden className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brass" />}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-current={activeSecondary ? 'page' : undefined}
            className={`relative flex min-h-12 w-full items-center justify-center gap-0.5 px-1 text-[13px] ${activeSecondary ? 'font-medium text-ink' : 'text-neutral-500'}`}
          >
            {/* The open section's name replaces "More"; the arrow goes so the name fits. */}
            <span className="truncate">{activeSecondary ? activeSecondary.short ?? activeSecondary.label : 'More'}</span>
            {!activeSecondary && <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden />}
            {activeSecondary && <span aria-hidden className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brass" />}
          </button>
        </li>
      </ul>

      <WideSections base={base} pathname={pathname} />

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="More in this trip" size="sm">
        <ul className="px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {SECONDARY.map(({ path, label, icon: Icon, hint }) => {
            const active = isActive(pathname, base, path);
            return (
              <li key={label}>
                <Link
                  href={base + path}
                  onClick={() => setMoreOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2.5 ${active ? 'bg-mint-soft' : 'active:bg-fog'}`}
                >
                  {Icon && (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-fog text-forest">
                      <Icon className="h-5 w-5" aria-hidden />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium text-ink">{label}</span>
                    <span className="block text-sm text-neutral-500">{hint}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Modal>
    </nav>
  );
}

/** Tablet and desktop: every section in one row, with a brass underline that slides between them. */
function WideSections({ base, pathname }: { base: string; pathname: string | null }) {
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
      if (!active || !active.offsetWidth) {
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
    <ul ref={listRef} className="relative hidden gap-1 overflow-x-auto border-b border-line [scrollbar-width:none] md:flex">
      {SECTIONS.map(({ path, label }) => {
        const active = isActive(pathname, base, path);
        return (
          <li key={label} className="shrink-0">
            <Link
              href={base + path}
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
  );
}
