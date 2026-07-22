'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { authService, User } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import {
  Settings, LogOut, Menu, X, Compass, Stamp, Map, Globe, Bookmark, Bell,
  Plane, ReceiptText, CheckCircle2, ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

// ── Notification helpers ────────────────────────────────────────────────────

interface Notification {
  id: string;
  type: 'invite' | 'expense' | 'stamp' | 'itinerary';
  title: string;
  body: string;
  time: Date;
  read: boolean;
  href?: string;
}

const SAMPLE_NOTIFICATIONS: Notification[] = [
  {
    id: '1',
    type: 'invite',
    title: 'Trip Invitation',
    body: 'Alex invited you to "Dubai Weekend Escape"',
    time: new Date(Date.now() - 1000 * 60 * 12),
    read: false,
    href: '/dashboard',
  },
  {
    id: '2',
    type: 'expense',
    title: 'New Expense Added',
    body: 'Sara added ₹2,400 • Dinner at Spice Route',
    time: new Date(Date.now() - 1000 * 60 * 60 * 2),
    read: false,
    href: '/dashboard',
  },
  {
    id: '3',
    type: 'stamp',
    title: 'Passport Stamp Verified',
    body: 'Your Dubai stamp has been GPS-verified!',
    time: new Date(Date.now() - 1000 * 60 * 60 * 5),
    read: true,
    href: '/passport',
  },
  {
    id: '4',
    type: 'itinerary',
    title: 'Itinerary Ready',
    body: '"Bali Wellness Escape" itinerary was generated',
    time: new Date(Date.now() - 1000 * 60 * 60 * 24),
    read: true,
    href: '/dashboard',
  },
];

const notifIcons: Record<string, React.ElementType> = {
  invite: Plane,
  expense: ReceiptText,
  stamp: Stamp,
  itinerary: CheckCircle2,
};

const notifColors: Record<string, string> = {
  invite: 'bg-[#C05C38]/10 text-[#C05C38]',
  expense: 'bg-amber-50 text-amber-600',
  stamp: 'bg-emerald-50 text-emerald-600',
  itinerary: 'bg-sky-50 text-sky-600',
};

function timeAgo(date: Date) {
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return format(date, 'MMM d');
}

// ── Layout ──────────────────────────────────────────────────────────────────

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
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>(SAMPLE_NOTIFICATIONS);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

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
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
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

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const navigation = [
    { name: 'My Trips', href: '/dashboard', icon: Map },
    { name: 'Explore', href: '/explore', icon: Globe },
    { name: 'Passport', href: '/passport', icon: Stamp },
    { name: 'Saved', href: '/saved', icon: Bookmark },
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

            <nav className="hidden md:flex items-center gap-1 h-full">
              {navigation.map((item) => {
                const isActive =
                  item.name === 'My Trips'
                    ? pathname === '/dashboard' || pathname?.includes('/trips')
                    : pathname?.startsWith(item.href!);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    className={`h-16 flex items-center gap-2 px-3.5 text-sm font-medium transition-all rounded-none border-b-2 ${
                      isActive
                        ? 'text-white border-[#C05C38] font-semibold'
                        : 'text-[#FAF6EE]/70 border-transparent hover:text-white hover:border-white/20'
                    }`}
                  >
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    {item.name}
                  </Link>
                );
              })}
            </nav>

            {/* Right side buttons */}
            <div className="flex items-center gap-3 text-white/80">
              
              <Link 
                href="/trips/new"
                className="hidden md:flex items-center gap-1.5 bg-[#C05C38] text-white px-4 py-2 rounded-full text-sm font-semibold hover:bg-[#A84A28] shadow-md transition"
              >
                <span className="text-lg leading-none mb-[2px]">+</span> New Trip
              </Link>

              {/* Notification Bell */}
              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => { setIsNotifOpen((v) => !v); setIsProfileOpen(false); }}
                  className="relative p-2 rounded-xl hover:bg-white/10 transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="w-5 h-5 text-white/80" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#C05C38] text-white text-[9px] font-bold flex items-center justify-center animate-pulse">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {isNotifOpen && (
                  <div className="absolute right-0 mt-3 w-80 rounded-2xl border border-neutral-200 bg-white shadow-2xl overflow-hidden z-50">
                    {/* Panel Header */}
                    <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100">
                      <div>
                        <p className="text-sm font-bold text-neutral-900">Notifications</p>
                        {unreadCount > 0 && (
                          <p className="text-[11px] text-neutral-400 mt-0.5">{unreadCount} unread</p>
                        )}
                      </div>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllRead}
                          className="text-[11px] font-semibold text-[#C05C38] hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>

                    {/* Notification Items */}
                    <div className="max-h-80 overflow-y-auto divide-y divide-neutral-50">
                      {notifications.map((n) => {
                        const Icon = notifIcons[n.type] || Bell;
                        return (
                          <Link
                            key={n.id}
                            href={n.href || '#'}
                            onClick={() => {
                              setNotifications((prev) =>
                                prev.map((item) => item.id === n.id ? { ...item, read: true } : item)
                              );
                              setIsNotifOpen(false);
                            }}
                            className={`flex items-start gap-3 px-4 py-3.5 hover:bg-neutral-50 transition-colors group ${
                              !n.read ? 'bg-[#FFF8F5]' : ''
                            }`}
                          >
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${notifColors[n.type]}`}>
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-1">
                                <p className={`text-xs font-semibold leading-tight ${!n.read ? 'text-neutral-900' : 'text-neutral-700'}`}>
                                  {n.title}
                                </p>
                                {!n.read && (
                                  <span className="w-2 h-2 rounded-full bg-[#C05C38] flex-shrink-0 mt-1" />
                                )}
                              </div>
                              <p className="text-[11px] text-neutral-500 mt-0.5 leading-snug line-clamp-2">{n.body}</p>
                              <p className="text-[10px] text-neutral-400 mt-1 font-medium">{timeAgo(n.time)}</p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>

                    {/* Footer */}
                    <div className="px-4 py-2.5 border-t border-neutral-100 bg-neutral-50">
                      <button className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-800 transition w-full text-center flex items-center justify-center gap-1">
                        View all notifications <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Button */}
              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => { setIsProfileOpen((v) => !v); setIsNotifOpen(false); }}
                  className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#C05C38] bg-[#C05C38]/20 shadow-sm font-semibold text-white text-sm"
                  aria-label="Open profile menu"
                >
                  {initials}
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
                  : pathname?.startsWith(item.href!);
              const Icon = item.icon;

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium ${
                    isActive
                      ? 'bg-[#C05C38] text-white'
                      : 'text-white/80 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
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
