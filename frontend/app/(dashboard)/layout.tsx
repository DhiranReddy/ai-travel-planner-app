'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { authService, User } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { Home, Map, Users, FileText, Settings, LogOut, Menu, X, Plane } from 'lucide-react';
import { toast } from 'sonner';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      logger.warn('User not authenticated, redirecting to login', {
        component: 'DashboardLayout',
        action: 'AUTH_CHECK',
      });
      router.push('/login');
      return;
    }

    const storedUser = authService.getStoredUser();
    if (storedUser) {
      setUser(storedUser);
      logger.info('User loaded from storage', {
        component: 'DashboardLayout',
        userId: storedUser.id,
      });
    }
  }, [router]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    logger.userAction('Logout clicked', 'Dashboard logout button', {
      component: 'DashboardLayout',
      action: 'LOGOUT',
    });
    await authService.logout();
    toast.success('Logged out successfully');
    router.push('/login');
  };

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: Home },
    { name: 'My Trips', href: '/trips', icon: Map },
    { name: 'Participants', href: '/participants', icon: Users },
    { name: 'Itineraries', href: '/itineraries', icon: FileText },
  ];

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <div className="text-center">
          <div className="relative w-12 h-12 mx-auto mb-4">
            <div className="animate-spin rounded-full h-12 w-12 border-2 border-stone-200 border-t-amber-700"></div>
          </div>
          <p className="text-stone-500 animate-pulse-soft">Loading dashboard…</p>
        </div>
      </div>
    );
  }

  const initials = user.name
    ? user.name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : user.email.slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-[#f7f1e8] text-stone-950">
      <header className="sticky top-0 z-30 bg-[#fbf7ef]/95 border-b border-stone-200 backdrop-blur-xl shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="flex h-16 items-center justify-between">
            <Link href="/dashboard" className="flex items-center gap-3 font-semibold text-stone-950">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-950 text-[#fbf7ef] shadow-sm">
                <Plane className="w-5 h-5" />
              </div>
              <span>Surfr</span>
            </Link>

            <nav className="hidden md:flex items-center gap-2">
              {navigation.map((item) => {
                const isActive = pathname === item.href || pathname?.startsWith(item.href + '/');
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                      isActive
                        ? 'bg-stone-950 text-[#fbf7ef]'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
                    }`}
                  >
                    {item.name}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-3">
              <Link
                href="/settings"
                className="hidden items-center gap-2 rounded-full border border-stone-200 bg-white/70 px-4 py-2 text-sm text-stone-600 hover:bg-white hover:text-stone-950 md:flex"
              >
                <Settings className="w-4 h-4" />
                Settings
              </Link>

              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => setIsProfileOpen((v) => !v)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-950 text-[#fbf7ef] text-sm font-semibold"
                >
                  {initials}
                </button>

                {isProfileOpen && (
                  <div className="absolute right-0 mt-3 w-60 rounded-2xl border border-stone-200 bg-[#fbf7ef] shadow-2xl shadow-stone-900/10">
                    <div className="p-4 border-b border-stone-200">
                      <p className="text-sm font-semibold text-stone-950 truncate">{user.name}</p>
                      <p className="text-xs text-stone-500 truncate mt-1">{user.email}</p>
                    </div>
                    <div className="p-2">
                      <Link
                        href="/settings"
                        onClick={() => setIsProfileOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-4 py-3 text-sm text-stone-700 hover:bg-stone-100 hover:text-stone-950"
                      >
                        <Settings className="w-4 h-4" />
                        Account settings
                      </Link>
                      <button
                        onClick={handleLogout}
                        className="mt-2 flex w-full items-center gap-2 rounded-xl bg-stone-950 px-4 py-3 text-sm text-[#fbf7ef] hover:bg-stone-800"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={() => setIsMobileMenuOpen((v) => !v)}
                className="md:hidden rounded-full border border-stone-200 bg-white/70 p-3 text-stone-600 hover:bg-white hover:text-stone-950"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-stone-200 bg-[#fbf7ef] px-4 py-4">
            <div className="space-y-2">
              {navigation.map((item) => {
                const isActive = pathname === item.href || pathname?.startsWith(item.href + '/');
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-3xl px-4 py-3 text-sm ${
                      isActive ? 'bg-stone-950 text-[#fbf7ef]' : 'text-stone-600 hover:bg-stone-100 hover:text-stone-950'
                    }`}
                  >
                    <item.icon className="w-4 h-4" />
                    {item.name}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <main className="bg-[#f7f1e8]">
        <div className="py-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">{children}</div>
        </div>
      </main>
    </div>
  );
}
