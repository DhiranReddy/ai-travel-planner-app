'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Globe, Map, MessageCircle, Plus, Stamp } from 'lucide-react';

const items = [
  { name: 'Assistant', href: '/dashboard', icon: MessageCircle, matches: (path: string) => path === '/dashboard' },
  { name: 'Trips', href: '/trips', icon: Map, matches: (path: string) => path.startsWith('/trips') && path !== '/trips/new' },
  { name: 'Create', href: '/trips/new', icon: Plus, primary: true, matches: (path: string) => path === '/trips/new' },
  { name: 'Explore', href: '/explore', icon: Globe, matches: (path: string) => path.startsWith('/explore') },
  { name: 'Passport', href: '/passport', icon: Stamp, matches: (path: string) => path.startsWith('/passport') },
];

export function MobileBottomNav() {
  const pathname = usePathname() || '';
  // The new-trip flow has its own Back and Continue bar in this spot.
  // Full-screen forms hide the tab bar, as native apps do while you fill one in.
  if (pathname === '/trips/new' || /^\/trips\/[^/]+\/(edit|preferences)$/.test(pathname)) return null;

  return (
    <nav className="mobile-bottom-nav md:hidden" aria-label="Primary mobile navigation">
      {items.map(({ name, href, icon: Icon, primary, matches }) => {
        const active = matches(pathname);
        return (
          <Link
            key={name}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`mobile-bottom-nav__item ${active ? 'is-active' : ''}`}
          >
            <span className={primary ? 'mobile-bottom-nav__primary' : ''}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{name}</span>
          </Link>
        );
      })}
    </nav>
  );
}
