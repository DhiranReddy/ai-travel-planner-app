'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bookmark, Globe, Map, Plus, Stamp } from 'lucide-react';

const items = [
  { name: 'Trips', href: '/dashboard', icon: Map, matches: (path: string) => path === '/dashboard' || path.includes('/trips') },
  { name: 'Explore', href: '/explore', icon: Globe, matches: (path: string) => path.startsWith('/explore') },
  { name: 'Create', href: '/trips/new', icon: Plus, primary: true, matches: (path: string) => path === '/trips/new' },
  { name: 'Passport', href: '/passport', icon: Stamp, matches: (path: string) => path.startsWith('/passport') },
  { name: 'Saved', href: '/saved', icon: Bookmark, matches: (path: string) => path.startsWith('/saved') },
];

export function MobileBottomNav() {
  const pathname = usePathname() || '';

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
