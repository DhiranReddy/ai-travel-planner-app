'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { authService, User } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { Home, Map, Users, FileText, Settings, LogOut, Menu, X } from 'lucide-react';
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

  // Close profile dropdown when clicking outside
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
      <div className="min-h-screen flex items-center justify-center bg-black">
        <div className="text-center">
          <div className="relative w-12 h-12 mx-auto mb-4">
            <div className="animate-spin rounded-full h-12 w-12 border-2 border-zinc-800 border-t-white"></div>
          </div>
          <p className="text-zinc-400 animate-pulse-soft">Loading...</p>
        </div>
      </div>
    );
  }

  const initials = user.name
    ? user.name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : user.email.slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-black">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-black border-b border-neutral-900 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
          <div className="flex items-center justify-between h-16">
            {/* Logo */}
            <Link href="/dashboard" className="flex items-center gap-3 flex-shrink-0">
              <div className="w-8 h-8 bg-neutral-900 rounded-lg flex items-center justify-center border border-neutral-800">
                <span className="text-base">✈️</span>
              </div>
              <span className="text-base font-semibold text-white">TravelPlanner</span>
            </Link>

            {/* Desktop Nav Links */}
            <nav className="hidden md:flex items-center gap-1">
              {navigation.map((item) => {
                const isActive = pathname === item.href || pathname?.startsWith(item.href + '/');
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-neutral-900 text-white border border-neutral-800'
                        : 'text-neutral-500 hover:text-white hover:bg-neutral-900/50'
                    }`}
                  >
                    {item.name}
                  </Link>
                );
              })}
            </nav>

            {/* Right: Settings + Profile */}
            <div className="flex items-center gap-2">
              <Link
                href="/settings"
                className={`p-2 rounded-xl transition-colors ${
                  pathname === '/settings'
                    ? 'bg-neutral-900 text-white border border-neutral-800'
                    : 'text-neutral-500 hover:text-white hover:bg-neutral-900'
                }`}
                title="Settings"
              >
                <Settings className="w-5 h-5" />
              </Link>

              {/* Profile dropdown */}
              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => setIsProfileOpen((v) => !v)}
                  className="flex items-center gap-2 p-1 rounded-xl hover:bg-neutral-900 transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center">
                    <span className="text-xs font-semibold text-white">{initials}</span>
                  </div>
                </button>

                {isProfileOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-neutral-950 border border-neutral-800 rounded-2xl shadow-xl overflow-hidden">
                    <div className="px-4 py-3 border-b border-neutral-800">
                      <p className="text-sm font-medium text-white truncate">{user.name}</p>
                      <p className="text-xs text-neutral-500 truncate mt-0.5">{user.email}</p>
                    </div>
                    <div className="p-2">
                      <Link
                        href="/settings"
                        onClick={() => setIsProfileOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-neutral-400 hover:text-white hover:bg-neutral-900 rounded-xl transition-colors"
                      >
                        <Settings className="w-4 h-4" />
                        Settings
                      </Link>
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-neutral-400 hover:text-white hover:bg-neutral-900 rounded-xl transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile menu toggle */}
              <button
                onClick={() => setIsMobileMenuOpen((v) => !v)}
                className="md:hidden p-2 rounded-xl text-neutral-500 hover:text-white hover:bg-neutral-900 transition-colors"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Nav */}
        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-neutral-900 px-4 py-3 space-y-1">
            {navigation.map((item) => {
              const isActive = pathname === item.href || pathname?.startsWith(item.href + '/');
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-neutral-900 text-white border border-neutral-800'
                      : 'text-neutral-500 hover:text-white hover:bg-neutral-900/50'
                  }`}
                >
                  <item.icon className="w-4 h-4" />
                  {item.name}
                </Link>
              );
            })}
          </div>
        )}
      </header>

      {/* Main content */}
      <main className="bg-black grid-pattern">
        <div className="py-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
