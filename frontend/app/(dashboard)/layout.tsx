'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bookmark, Compass, Globe2, LogOut, Map, Plus, Settings, Stamp } from 'lucide-react';
import { toast } from 'sonner';
import { authService, User } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';

const navigation = [
  { name: 'My trips', href: '/dashboard', icon: Map, matches: (path: string) => path === '/dashboard' || path.includes('/trips') },
  { name: 'Explore', href: '/explore', icon: Globe2, matches: (path: string) => path.startsWith('/explore') },
  { name: 'Passport', href: '/passport', icon: Stamp, matches: (path: string) => path.startsWith('/passport') },
  { name: 'Saved', href: '/saved', icon: Bookmark, matches: (path: string) => path.startsWith('/saved') },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || '';
  const [user, setUser] = useState<User | null>(() => authService.getStoredUser());
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    authService.getCurrentUser().then((current) => {
      if (!active) return;
      setUser(current);
      localStorage.setItem('user', JSON.stringify(current));
    }).catch(() => active && router.replace('/login'));
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) setIsProfileOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const handleLogout = async () => {
    logger.userAction('Logout clicked', 'Dashboard rail', { component: 'DashboardLayout', action: 'LOGOUT' });
    await authService.logout();
    toast.success('Logged out successfully');
    router.push('/login');
  };

  if (!user) return <div className="grid min-h-screen place-items-center bg-[#f8f8f8]"><div className="text-center"><Compass className="mx-auto h-9 w-9 animate-pulse text-[#292928]" /><p className="mt-3 text-sm text-[#777]">Opening your journeys…</p></div></div>;

  const initials = user.name ? user.name.split(' ').map((part) => part[0]).join('').toUpperCase().slice(0, 2) : user.email.slice(0, 2).toUpperCase();
  const isMapWorkspace = pathname === '/dashboard';

  return (
    <div className="min-h-screen bg-[#f8f8f8] font-sans text-[#292928] md:flex">
      <aside className="sticky top-0 z-40 hidden h-screen w-[78px] shrink-0 flex-col items-center border-r border-black/10 bg-white py-5 md:flex">
        <Link href="/dashboard" aria-label="WandrAI home" className="grid h-11 w-11 place-items-center rounded-full border-2 border-[#292928] bg-white text-[#292928]"><Compass className="h-5 w-5" /></Link>
        <nav className="mt-16 flex flex-1 flex-col items-center gap-3" aria-label="Main navigation">
          {navigation.map(({ name, href, icon: Icon, matches }) => {
            const active = matches(pathname);
            return <Link key={name} href={href} title={name} aria-label={name} aria-current={active ? 'page' : undefined} className={`grid h-11 w-11 place-items-center rounded-[15px] transition ${active ? 'bg-[#f8f8f8] text-[#292928]' : 'text-[#929292] hover:bg-[#f8f8f8] hover:text-[#292928]'}`}><Icon className="h-[19px] w-[19px]" strokeWidth={1.8} /></Link>;
          })}
          <Link href="/trips/new" title="Plan a new trip" aria-label="Plan a new trip" className="mt-3 grid h-11 w-11 place-items-center rounded-[15px] bg-[#c3f832] text-[#292928] transition hover:bg-[#b5eb20]"><Plus className="h-5 w-5" /></Link>
        </nav>
        <div className="flex flex-col items-center gap-3" ref={profileRef}>
          <Link href="/settings" title="Settings" aria-label="Settings" className="grid h-11 w-11 place-items-center rounded-[15px] text-[#929292] hover:bg-[#f8f8f8] hover:text-[#292928]"><Settings className="h-[19px] w-[19px]" strokeWidth={1.8} /></Link>
          <button onClick={() => setIsProfileOpen((open) => !open)} aria-label="Open profile menu" className="grid h-10 w-10 place-items-center rounded-full bg-[#292928] text-xs font-semibold text-white">{initials}</button>
          {isProfileOpen && <div className="absolute bottom-5 left-[66px] z-50 w-64 rounded-2xl border border-black/10 bg-white p-2 shadow-2xl">
            <div className="border-b border-black/5 px-3 py-3"><p className="truncate text-sm font-semibold">{user.name}</p><p className="mt-1 truncate text-xs text-[#7c7871]">{user.email}</p></div>
            <Link href="/settings" onClick={() => setIsProfileOpen(false)} className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-[#f5f3ef]"><Settings className="h-4 w-4" /> Account settings</Link>
            <button onClick={handleLogout} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-[#a3472b] hover:bg-[#fff4ef]"><LogOut className="h-4 w-4" /> Sign out</button>
          </div>}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-black/10 bg-white/95 px-4 backdrop-blur md:hidden">
          <Link href="/dashboard" className="flex items-center gap-2.5 font-semibold"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#292928] text-white"><Compass className="h-[18px] w-[18px]" /></span><span>WandrAI</span></Link>
          <div className="flex items-center gap-2"><Link href="/trips/new" className="grid h-9 w-9 place-items-center rounded-full bg-[#c3f832] text-[#292928]" aria-label="Plan a new trip"><Plus className="h-[18px] w-[18px]" /></Link><Link href="/settings" className="grid h-9 w-9 place-items-center rounded-full bg-[#292928] text-[11px] font-semibold text-white" aria-label="Account settings">{initials}</Link></div>
        </header>
        <main className="min-h-[calc(100vh-4rem)] md:min-h-screen md:p-3">
          {isMapWorkspace ? children : (
            <div className="min-h-[calc(100vh-4rem)] bg-white px-4 py-6 pb-24 sm:px-6 md:min-h-[calc(100vh-1.5rem)] md:rounded-[24px] md:px-8 md:py-8 md:pb-8">
              <div className="mx-auto w-full max-w-7xl">{children}</div>
            </div>
          )}
        </main>
      </div>
      <MobileBottomNav />
    </div>
  );
}
