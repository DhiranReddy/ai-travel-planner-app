'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, ChevronLeft } from 'lucide-react';
import { tripService } from '@/lib/trip-service';
import { markBack } from '@/lib/nav-direction';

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
      className="safe-top sticky top-0 z-30 bg-canvas/85 shadow-[0_1px_0_rgba(17,17,17,0.06)] backdrop-blur-2xl backdrop-saturate-150 md:hidden"
    >
      <div className={`flex items-center gap-1 ${nested ? 'h-12 px-1.5' : 'h-[52px] px-2'}`}>
        {nested ? (
          // Up one level, always to the same place, like an app's back button.
          <Link
            href={nested.back}
            onClick={markBack}
            aria-label="Back"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink active:bg-black/5"
          >
            <ChevronLeft className="h-6 w-6" strokeWidth={2} aria-hidden />
          </Link>
        ) : (
          <span className="w-2.5" aria-hidden />
        )}
        <h1 className={`min-w-0 flex-1 truncate text-ink ${nested ? 'text-[17px] font-[600]' : 'text-[26px] font-[700] leading-none tracking-[-0.025em]'}`}>
          {title}
        </h1>
        {!nested && (
          <Link href="/saved" aria-label="Saved itineraries" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink active:bg-black/5">
            <Bookmark className="h-[22px] w-[22px]" strokeWidth={1.9} aria-hidden />
          </Link>
        )}
        {!nested && (
          <Link href="/settings" aria-label="Account settings" className="grid h-11 w-11 shrink-0 place-items-center rounded-full">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-[15px] font-[700] text-white">{initials.slice(0, 1)}</span>
          </Link>
        )}
      </div>
    </header>
  );
}
