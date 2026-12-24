'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, House, Luggage, SquarePlus, Stamp } from 'lucide-react';

const items = [
  { name: 'Home', href: '/dashboard', icon: House, matches: (path: string) => path === '/dashboard' },
  { name: 'Trips', href: '/trips', icon: Luggage, matches: (path: string) => path.startsWith('/trips') && path !== '/trips/new' },
  { name: 'New trip', href: '/trips/new', icon: SquarePlus, matches: (path: string) => path === '/trips/new' },
  { name: 'Explore', href: '/explore', icon: Compass, matches: (path: string) => path.startsWith('/explore') },
  { name: 'Passport', href: '/passport', icon: Stamp, matches: (path: string) => path.startsWith('/passport') },
];

export function MobileBottomNav() {
  const pathname = usePathname() || '';
  // The new-trip flow has its own Back and Continue bar in this spot.
  // Full-screen forms hide the tab bar, as native apps do while you fill one in.
  if (pathname === '/trips/new' || /^\/trips\/[^/]+\/(edit|preferences)$/.test(pathname)) return null;

  return (
    <nav className="mobile-bottom-nav md:hidden" aria-label="Primary mobile navigation">
      {items.map(({ name, href, icon: Icon, matches }) => {
        const active = matches(pathname);
        return (
          <Link
            key={name}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`mobile-bottom-nav__item ${active ? 'is-active' : ''}`}
          >
            <Icon className="h-[23px] w-[23px]" strokeWidth={active ? 2.3 : 1.8} aria-hidden="true" />
            <span>{name}</span>
          </Link>
        );
      })}
    </nav>
  );
}
