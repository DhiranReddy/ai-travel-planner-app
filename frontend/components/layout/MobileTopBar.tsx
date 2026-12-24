'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, ChevronLeft } from 'lucide-react';
import { tripService } from '@/lib/trip-service';

/** Top-level screens: the ones in the tab bar. They get a title, not a back button. */
const ROOT_TITLES: Record<string, string> = {
  '/trips': 'Trips',
  '/explore': 'Explore',
  '/passport': 'Passport',
};

/** Screens reached from somewhere else: a back button, their title, and where back goes. */
function nestedScreen(pathname: string): { title: string; back: string } | null {
  if (pathname === '/saved') return { title: 'Saved', back: '/trips' };
  if (pathname === '/settings') return { title: 'Settings', back: '/dashboard' };
  if (pathname.startsWith('/explore/')) return { title: 'Itinerary', back: '/explore' };
  const trip = /^\/trips\/([^/]+)(\/[^/]+)?/.exec(pathname);
  if (trip) {
    // Forms under a trip are named for what they do; the trip's own screens carry its name.
    const form = trip[2] === '/edit' ? 'Edit trip' : trip[2] === '/preferences' ? 'Preferences' : '';
    return { title: form, back: form ? `/trips/${trip[1]}` : '/trips' };
  }
  return null;
}

/**
 * The phone's navigation bar, like a native app's: each screen says what it is, and
 * screens below the tabs get a back button. Hidden from tablet width up (the sidebar takes over)
 * and on Home, which has its own bar with the trip switcher.
 */
export function MobileTopBar({ initials }: { initials: string }) {
  const pathname = usePathname() || '';
  const tripId = /^\/trips\/(?!new$)([^/]+)/.exec(pathname)?.[1];
  // Same query key as the trip pages, so this reads their cache rather than asking again.
  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId as string),
    enabled: !!tripId,
  });

  // Home draws its own bar; the new-trip flow is a full-screen sheet with its own close button.
  if (pathname === '/dashboard' || pathname === '/trips/new') return null;

  const rootTitle = ROOT_TITLES[pathname];
  const nested = rootTitle ? null : nestedScreen(pathname);
  const title = rootTitle ?? (nested?.title || (tripId ? trip?.name ?? '' : 'WandrAI'));

  return (
    <header
      data-app-chrome
      className="safe-top sticky top-0 z-30 bg-fog/90 shadow-[0_1px_0_var(--ui-line)] backdrop-blur-xl md:hidden"
    >
      <div className="flex h-14 items-center gap-1 px-2">
        {nested ? (
          // Up one level, always to the same place, like an app's back button.
          <Link
            href={nested.back}
            aria-label="Back"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink active:bg-fog"
          >
            <ChevronLeft className="h-6 w-6" strokeWidth={2} aria-hidden />
          </Link>
        ) : (
          <span className="w-2" aria-hidden />
        )}
        <h1 className={`min-w-0 flex-1 truncate ${nested ? 'text-[17px] font-semibold' : 'font-serif text-[26px] leading-none'} text-ink`}>
          {title}
        </h1>
        {!nested && (
          <Link href="/saved" aria-label="Saved itineraries" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink active:bg-fog">
            <Bookmark className="h-[21px] w-[21px]" aria-hidden />
          </Link>
        )}
        {!nested && (
          <Link href="/settings" aria-label="Account settings" className="grid h-11 w-11 shrink-0 place-items-center rounded-full">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-forest text-xs font-medium text-white">{initials}</span>
          </Link>
        )}
      </div>
    </header>
  );
}
