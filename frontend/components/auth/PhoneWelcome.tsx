'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LogoMark } from '@/components/Logo';

/**
 * The first screen a new person sees in the phone app: a full-bleed destination photo
 * that slowly crossfades, the promise in one line, and two ways in. Photos are from
 * Wikimedia Commons under the licences credited on screen.
 */
const PHOTOS = [
  {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/dc/City_Palace%2C_Udaipur%2C_20191207_0532_6964.jpg/1280px-City_Palace%2C_Udaipur%2C_20191207_0532_6964.jpg',
    place: 'City Palace, Udaipur',
    credit: 'Jakub Hałun, CC BY-SA 4.0',
    page: 'https://commons.wikimedia.org/wiki/File:City_Palace,_Udaipur,_20191207_0532_6964.jpg',
  },
  {
    src: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/Munnar_Plantation_hills.jpg/1280px-Munnar_Plantation_hills.jpg',
    place: 'Tea hills, Munnar',
    credit: 'Antonio Sinoy, CC0',
    page: 'https://commons.wikimedia.org/wiki/File:Munnar_Plantation_hills.jpg',
  },
];

export function PhoneWelcome({ onSignIn }: { onSignIn: () => void }) {
  const [index, setIndex] = useState(0);
  // A photo shows once it has fully loaded, so slow connections never see it draw top-down.
  const [loaded, setLoaded] = useState<string[]>([]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % PHOTOS.length), 6000);
    return () => window.clearInterval(timer);
  }, []);

  const photo = PHOTOS[index];

  return (
    <div data-app-shell className="fixed inset-0 z-50 overflow-hidden bg-forest text-white md:hidden">
      {PHOTOS.map((p, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- remote Commons photos, sized by the CDN
        <img
          key={p.src}
          src={p.src}
          alt=""
          aria-hidden
          fetchPriority={i === 0 ? 'high' : 'low'}
          onLoad={() => setLoaded((l) => [...l, p.src])}
          // Loaded from cache before hydration: onLoad already fired.
          ref={(el) => { if (el?.complete && el.naturalWidth && !loaded.includes(p.src)) setLoaded((l) => [...l, p.src]); }}
          className={`welcome-photo absolute inset-0 h-full w-full object-cover transition-opacity duration-[1500ms] ease-out ${i === index && loaded.includes(p.src) ? 'opacity-100' : 'opacity-0'}`}
        />
      ))}
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/20 to-black/90" />

      <div className="relative flex h-full flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2.5">
          <LogoMark size="sm" />
          <span className="text-[17px] font-[600] tracking-[-0.01em]">WandrAI</span>
        </div>

        <div className="mt-auto">
          <h1 className="text-[44px] font-[700] leading-[1.02] tracking-[-0.035em]">
            Plan less.
            <br />
            Wander more.
          </h1>
          <p className="mt-4 max-w-[19rem] text-[17px] leading-snug text-white/85">
            Say where you&apos;re going and who&apos;s coming. WandrAI writes the days, splits the costs and keeps everyone in the loop.
          </p>

          <Link
            href="/register"
            data-haptic
            className="mt-8 flex h-14 w-full items-center justify-center rounded-full bg-white text-[17px] font-[600] text-ink active:scale-[0.98] transition-transform"
          >
            Get started
          </Link>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-2 flex h-12 w-full items-center justify-center rounded-full text-[16px] font-medium text-white/90 active:bg-white/10"
          >
            I already have an account
          </button>

          <a
            href={photo.page}
            target="_blank"
            rel="noreferrer"
            className="mt-3 block text-center text-[11px] text-white/55"
          >
            {photo.place} · Photo: {photo.credit}
          </a>
        </div>
      </div>
    </div>
  );
}
