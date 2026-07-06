'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { authService, User } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { Settings, LogOut, Menu, X, Compass, Search, Bell } from 'lucide-react';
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
    { name: 'Explore', href: '/explore' },
    { name: 'My Trips', href: '/dashboard' },
    { name: 'Discover', href: '/discover' },
    { name: 'Saved', href: '/saved' },
  ];

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF6EE]">
        <div className="text-center">
          <div className="relative w-12 h-12 mx-auto mb-4">
            <div className="animate-spin rounded-full h-12 w-12 border-2 border-stone-200 border-t-[#C05C38]"></div>
          </div>
          <p className="text-stone-500 animate-pulse">Loading dashboard…</p>
        </div>
      </div>
    );
  }

  const initials = user.name
    ? user.name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : user.email.slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-neutral-900 font-sans flex flex-col">
      {/* Premium Navbar */}
      <header className="sticky top-0 z-30 bg-[#2E1E12] border-b border-[#2E1E12]/20 shadow-md">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            
            {/* Logo */}
            <Link href="/dashboard" className="flex items-center gap-2.5 font-semibold text-white">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#C05C38] text-white shadow-md">
                <Compass className="w-5 h-5" />
              </div>
              <span className="font-serif font-semibold text-xl tracking-wide">
                Wandr<span className="font-sans font-light text-white/90">AI</span>
              </span>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-8 h-full">
              {navigation.map((item) => {
                // Highlight 'My Trips' active if on dashboard or in any trip flow
                const isActive =
                  item.name === 'My Trips'
                    ? pathname === '/dashboard' || pathname?.includes('/trips')
                    : pathname === item.href;

                return (
                  <Link
                    key={item.name}
                    href={item.name === 'My Trips' ? '/dashboard' : '/dashboard'} // For demo/mock navigation fallback to dashboard
                    className={`h-16 flex items-center px-1 text-sm font-medium transition-all ${
                      isActive
                        ? 'text-white border-b-2 border-[#C05C38] font-semibold'
                        : 'text-[#FAF6EE]/80 hover:text-white'
                    }`}
                  >
                    {item.name}
                  </Link>
                );
              })}
            </nav>

            {/* Right side buttons */}
            <div className="flex items-center gap-4 text-white/80">
              
              <Link 
                href="/trips/new"
                className="hidden md:flex items-center gap-1.5 bg-[#C05C38] text-white px-4 py-2 rounded-full text-sm font-semibold hover:bg-[#A84A28] shadow-md transition"
              >
                <span className="text-lg leading-none mb-[2px]">+</span> New Trip
              </Link>

              <button className="hover:text-white transition p-1">
                <Search className="w-5 h-5" />
              </button>
              
              <button className="relative hover:text-white transition p-1">
                <Bell className="w-5 h-5" />
                <span className="absolute top-1 right-1 w-2 h-2 bg-[#C05C38] rounded-full border border-[#2E1E12]" />
              </button>

              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => setIsProfileOpen((v) => !v)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#C05C38] overflow-hidden bg-[#C05C38]/20 shadow-sm"
                >
                  <img
                    src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=100&q=80"
                    alt="User profile"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      // Fallback to text initials if image fails
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                  <span className="text-white text-xs font-semibold">{initials}</span>
                </button>

                {isProfileOpen && (
                  <div className="absolute right-0 mt-3 w-60 rounded-2xl border border-stone-200 bg-white p-2 shadow-2xl text-neutral-900">
                    <div className="p-3 border-b border-stone-100">
                      <p className="text-sm font-semibold text-neutral-900 truncate">{user.name}</p>
                      <p className="text-xs text-neutral-500 truncate mt-1">{user.email}</p>
                    </div>
                    <div className="p-1">
                      <Link
                        href="/settings"
                        onClick={() => setIsProfileOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm text-neutral-700 hover:bg-neutral-50"
                      >
                        <Settings className="w-4 h-4" />
                        Account settings
                      </Link>
                      <button
                        onClick={handleLogout}
                        className="mt-2 flex w-full items-center gap-2 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm text-white hover:bg-neutral-800"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Mobile menu trigger */}
              <button
                onClick={() => setIsMobileMenuOpen((v) => !v)}
                className="md:hidden p-1 text-white hover:text-white/80"
              >
                {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {isMobileMenuOpen && (
          <div className="md:hidden border-t border-[#2E1E12]/50 bg-[#2E1E12] px-6 py-4 space-y-2">
            {navigation.map((item) => {
              const isActive =
                item.name === 'My Trips'
                  ? pathname === '/dashboard' || pathname?.includes('/trips')
                  : pathname === item.href;

              return (
                <Link
                  key={item.name}
                  href={item.name === 'My Trips' ? '/dashboard' : '/dashboard'}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center rounded-xl px-4 py-3 text-sm font-medium ${
                    isActive
                      ? 'bg-[#C05C38] text-white'
                      : 'text-white/80 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.name}
                </Link>
              );
            })}
          </div>
        )}
      </header>

      {/* Main Page Area */}
      <main className="flex-1 bg-[#FAF6EE] py-8">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
