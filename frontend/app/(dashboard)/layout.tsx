'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Bookmark, ChevronDown, Globe2, LogOut, Map, MessageCircle, PanelLeft, Plus, Search, Settings, Stamp } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/api-client';
import { authService, type User } from '@/lib/auth-service';
import { tripService } from '@/lib/trip-service';
import { sortTripsSoonest } from '@/lib/trip-order';
import { logger } from '@/lib/logger';
import { usePageTitle } from '@/lib/use-page-title';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { MobileTopBar } from '@/components/layout/MobileTopBar';
import { PullToRefresh } from '@/components/layout/PullToRefresh';
import { Logo, LogoMark } from '@/components/Logo';
import { Collapse } from '@/components/ui/collapse';
import { AiStatusBanner } from '@/components/AiStatusBanner';
import { HometownGate } from '@/components/HometownGate';

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Travel assistant',
  '/trips': 'My trips',
  '/trips/new': 'New trip',
  '/explore': 'Explore',
  '/passport': 'Passport',
  '/saved': 'Saved',
  '/settings': 'Settings',
};

const navigation = [
  { name: 'Travel assistant', href: '/dashboard', icon: MessageCircle, matches: (path: string) => path === '/dashboard' },
  { name: 'My trips', href: '/trips', icon: Map, matches: (path: string) => path.startsWith('/trips') || path.startsWith('/itineraries') || path.startsWith('/participants'), count: true },
  { name: 'Explore', href: '/explore', icon: Globe2, matches: (path: string) => path.startsWith('/explore') },
  { name: 'Passport', href: '/passport', icon: Stamp, matches: (path: string) => path.startsWith('/passport') },
  { name: 'Saved', href: '/saved', icon: Bookmark, matches: (path: string) => path.startsWith('/saved') },
];

const noSubscribe = () => () => {};
const readCachedUser = () => localStorage.getItem('user');

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || '';
  // One shared ['me'] query: pages that need the profile read the same cache instead of
  // calling /auth/me again. Pages render only once it has confirmed the session, so their
  // own requests don't all hit 401, refresh and retry.
  const { data: user = null, isError: authFailed, error: authError } = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const current = await authService.getCurrentUser();
      localStorage.setItem('user', JSON.stringify(current));
      return current;
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  // The profile saved on the last visit draws the app's frame (header, tabs, sidebar) at once,
  // instead of a blank logo while the server confirms the session. Page content still waits.
  const cachedUserJson = useSyncExternalStore(noSubscribe, readCachedUser, () => null);
  const cachedUser = useMemo<User | null>(() => {
    try {
      return cachedUserJson ? (JSON.parse(cachedUserJson) as User) : null;
    } catch {
      return null;
    }
  }, [cachedUserJson]);
  // The device's saved query cache can fill ['me'] before this layout hydrates; until then
  // it must draw what the server drew (no user), or React throws the page away and rebuilds it.
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const shellUser = hydrated ? user ?? (authFailed ? null : cachedUser) : null;
  // Stays mounted once shown, so it can go on to the verify step after the hometown is saved.
  const [askHometown, setAskHometown] = useState(false);
  if (user && !user.hometown && !askHometown) setAskHometown(true);
  const [collapsed, setCollapsed] = useState(false);
  const [recentOpen, setRecentOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  // A 401 is already handled by the API client with a full reload to /login. Starting a second
  // navigation here cancels that one, and the iOS shell then shows its offline page.
  const authStatus = (authError as { response?: { status?: number } } | null)?.response?.status;
  useEffect(() => {
    if (authFailed && authStatus !== 401) router.replace('/login');
  }, [authFailed, authStatus, router]);

  // Wake the AI service (it sleeps on the free server) while the person looks around,
  // so it is ready by the time they generate a plan or ask the assistant.
  const userId = user?.id;
  useEffect(() => {
    if (userId) apiClient.post('/itineraries/warm-up').catch(() => {});
  }, [userId]);

  // A new screen opens at its top, as in an app. Next.js would only scroll the page's own
  // section into view, which leaves it tucked under the sticky phone header. Back and
  // forward keep the browser's restored position.
  const cameBack = useRef(false);
  useEffect(() => {
    const onPop = () => { cameBack.current = true; };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    if (cameBack.current) cameBack.current = false;
    else window.scrollTo(0, 0);
  }, [pathname]);

  // Trip pages set their own title ("Expenses · Goa trip · WandrAI") in the trip layout.
  const isTripPage = /^\/trips\/(?!new$)[^/]+/.test(pathname);
  usePageTitle(isTripPage ? [] : [PAGE_TITLES[pathname] ?? null], !isTripPage);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) setIsProfileOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const { data: trips = [], isPending: tripsLoading } = useQuery({ queryKey: ['trips'], queryFn: () => tripService.getTrips(), enabled: !!user });
  const recentTrips = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortTripsSoonest(trips)
      .filter((t) => t.status !== 'cancelled')
      .filter((t) => !q || `${t.name} ${t.destinations?.join(' ')} ${t.destination ?? ''}`.toLowerCase().includes(q))
      .slice(0, q ? 12 : 5);
  }, [trips, search]);

  const handleLogout = async () => {
    logger.userAction('Logout clicked', 'Sidebar', { component: 'DashboardLayout', action: 'LOGOUT' });
    await authService.logout();
    toast.success('Signed out');
    router.push('/login');
  };

  if (!shellUser) {
    return (
      <div className="grid min-h-screen place-items-center bg-white" role="status">
        <div className="text-center"><span className="inline-block animate-pulse"><LogoMark /></span><p className="mt-3 text-sm text-muted">Opening your trips…</p></div>
      </div>
    );
  }

  const initials = shellUser.name ? shellUser.name.split(' ').map((part) => part[0]).join('').toUpperCase().slice(0, 2) : shellUser.email.slice(0, 2).toUpperCase();
  const isWorkspace = pathname === '/dashboard';

  return (
    <div data-app-shell className="min-h-screen bg-canvas font-sans text-ink md:flex md:bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-forest focus:px-4 focus:py-2 focus:text-sm focus:text-white">Skip to content</a>
      <aside data-app-chrome className={`sticky top-0 z-40 hidden h-screen shrink-0 flex-col border-r border-line bg-white transition-[width,padding] duration-300 ease-out md:flex ${collapsed ? 'w-[68px] items-center px-2 py-4' : 'w-[248px] p-4'}`}>
        <div className={`flex items-center ${collapsed ? 'flex-col gap-4' : 'justify-between'}`}>
          {collapsed ? <Link href="/dashboard" aria-label="WandrAI home"><LogoMark size="sm" /></Link> : <Logo href="/dashboard" size="sm" />}
          <button type="button" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-fog hover:text-ink">
            <PanelLeft className="h-[18px] w-[18px]" />
          </button>
        </div>

        {collapsed ? (
          <Link href="/trips/new" aria-label="New trip" title="New trip" className="mt-5 grid h-10 w-10 place-items-center rounded-[10px] bg-signal text-white hover:bg-signal-hover"><Plus className="h-[18px] w-[18px]" /></Link>
        ) : (
          <>
            <label className="mt-5 flex items-center gap-2 rounded-[10px] border border-line px-3 py-2 text-sm text-muted focus-within:border-signal focus-within:ring-2 focus-within:ring-signal/15">
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <input value={search} onChange={(e) => { setSearch(e.target.value); setRecentOpen(true); }} placeholder="Search trips…" aria-label="Search trips" className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted focus:ring-0 focus-visible:outline-none" />
            </label>
            <Link href="/trips/new" className="mt-3 flex h-10 items-center justify-center gap-1.5 rounded-[10px] bg-signal text-sm font-medium text-white hover:bg-signal-hover"><Plus className="h-4 w-4" /> New trip</Link>
          </>
        )}

        <div className="mt-5" />
        <nav className={`flex flex-col gap-0.5 ${collapsed ? 'mt-5 items-center' : 'mt-2'}`} aria-label="Main navigation">
          {navigation.map(({ name, href, icon: Icon, matches, count }) => {
            const active = matches(pathname);
            return (
              <Link key={name} href={href} title={collapsed ? name : undefined} aria-label={collapsed ? name : undefined} aria-current={active ? 'page' : undefined}
                className={`flex items-center rounded-[10px] text-sm transition ${collapsed ? 'h-10 w-10 justify-center' : 'gap-2.5 px-2.5 py-2'} ${active ? 'bg-mint-soft font-medium text-ink' : 'text-ink/70 hover:bg-fog hover:text-ink'}`}>
                <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} />
                {!collapsed && <>{name}{count && trips.length > 0 && <span className={`ml-auto rounded-md px-1.5 text-xs ${active ? 'bg-signal text-white' : 'text-muted'}`}>{trips.length}</span>}</>}
              </Link>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="mt-5 min-h-0 flex-1 overflow-y-auto border-t border-line pt-4">
            <button type="button" onClick={() => setRecentOpen((v) => !v)} aria-expanded={recentOpen} className="flex w-full items-center justify-between px-2 text-xs font-medium text-muted hover:text-ink">
              {search ? 'Search results' : 'Your trips'} <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-300 ease-out ${recentOpen ? '' : '-rotate-90'}`} />
            </button>
            <Collapse open={recentOpen} className="max-h-full">
              <div className="mt-2 max-h-full space-y-0.5 overflow-y-auto pb-2">
                {recentTrips.length ? recentTrips.map((trip) => (
                  <Link key={trip.id} href={`/trips/${trip.id}`} className={`block truncate rounded-lg px-2 py-1.5 text-sm ${pathname.startsWith(`/trips/${trip.id}`) ? 'bg-fog text-ink' : 'text-muted hover:bg-fog hover:text-ink'}`}>
                    {trip.name || trip.destinations?.[0] || 'Untitled trip'}
                  </Link>
                )) : tripsLoading ? (
                  <div className="space-y-2 px-2 py-1.5" aria-label="Loading trips">
                    {[0, 1, 2].map((i) => <div key={i} className="h-4 animate-pulse rounded bg-fog" style={{ width: `${80 - i * 15}%` }} />)}
                  </div>
                ) : <p className="px-2 py-1.5 text-sm text-muted">{search ? 'No trips match your search.' : 'Your trips will show up here.'}</p>}
              </div>
            </Collapse>
          </div>
        )}

        <div className={`relative ${collapsed ? 'mt-auto' : 'mt-auto border-t border-line pt-3'}`} ref={profileRef}>
          <button type="button" onClick={() => setIsProfileOpen((open) => !open)} aria-label="Open profile menu" aria-expanded={isProfileOpen} className={`flex w-full items-center gap-2.5 rounded-[10px] text-left hover:bg-fog ${collapsed ? 'justify-center p-1' : 'p-1.5'}`}>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-forest text-xs font-medium text-white">{initials}</span>
            {!collapsed && <span className="min-w-0"><span className="block truncate text-sm font-medium">{shellUser.name}</span><span className="block truncate text-xs text-muted">{shellUser.email}</span></span>}
          </button>
          {isProfileOpen && (
            <div className={`absolute bottom-full z-50 mb-2 w-60 origin-bottom animate-menu-in rounded-xl border border-line bg-white p-1.5 shadow-xl ${collapsed ? 'left-0' : 'left-0 right-0 w-auto'}`}>
              <Link href="/settings" onClick={() => setIsProfileOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-fog"><Settings className="h-4 w-4" /> Account settings</Link>
              <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-700 hover:bg-red-50"><LogOut className="h-4 w-4" /> Sign out</button>
            </div>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <MobileTopBar initials={initials} />
        <AiStatusBanner />
        {askHometown && user && <HometownGate user={user} />}
        <main id="main" tabIndex={-1} className={`outline-none md:min-h-screen ${isWorkspace ? 'max-md:!pb-0' : ''}`}>
          {!user ? (
            <div className="grid min-h-[50vh] place-items-center" role="status" aria-label="Loading">
              <span className="inline-block animate-pulse"><LogoMark /></span>
            </div>
          ) : isWorkspace ? children : (
            <div className="px-5 py-4 sm:px-6 sm:py-6 md:px-8 md:py-8 md:pb-10">
              <div className="mx-auto w-full max-w-7xl">{children}</div>
            </div>
          )}
        </main>
      </div>
      <MobileBottomNav />
      <PullToRefresh />
    </div>
  );
}
