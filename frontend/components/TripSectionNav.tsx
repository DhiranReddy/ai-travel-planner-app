'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const SECTIONS = [
  { path: '', label: 'Overview' },
  { path: '/itinerary', label: 'Itinerary' },
  { path: '/timeline', label: 'Timeline' },
  { path: '/expenses', label: 'Expenses' },
  { path: '/participants', label: 'People' },
  { path: '/voting', label: 'Voting' },
  { path: '/planning-tools', label: 'Tools' },
  { path: '/questionnaires', label: 'Questionnaires' },
  { path: '/photos', label: 'Photos' },
  { path: '/files', label: 'Files' },
];

/** The trip's sections as one quiet, scrollable row; the current one is underlined in brass. */
export default function TripSectionNav({ tripId }: { tripId: string }) {
  const pathname = usePathname();
  const base = `/trips/${tripId}`;

  return (
    <nav aria-label="Trip sections" className="sticky top-14 z-20 -mx-1 md:top-0 bg-fog/90 px-1 backdrop-blur-md">
      <ul className="flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {SECTIONS.map(({ path, label }) => {
          const href = base + path;
          const active = path ? pathname?.startsWith(href) : pathname === base;
          return (
            <li key={label} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`relative block px-3 py-3.5 text-sm transition-colors ${
                  active ? 'font-medium text-ink' : 'text-neutral-500 hover:text-ink'
                }`}
              >
                {label}
                {active && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brass" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
