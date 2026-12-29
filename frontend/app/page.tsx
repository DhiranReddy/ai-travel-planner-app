'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
import {
  Bell, Bookmark, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, CloudSun, Copy,
  DollarSign, Globe2, Map, MapPin, Menu, MessageCircle, MoreVertical, PanelLeft, Pencil, Plus, Search,
  Send, Sparkles, Stamp, UserPlus, Users, X,
} from 'lucide-react';
import { Logo, LogoMark, Wordmark } from '@/components/Logo';
import { MapBackdrop } from '@/components/MapBackdrop';
import { Reveal } from '@/components/Reveal';

const nav = [
  { label: 'Overview', href: '#overview' },
  { label: 'How it works', href: '#features' },
  { label: 'Benefits', href: '#benefits' },
  { label: 'Stories', href: '#stories' },
];

const benefits = [
  { title: 'Plan in minutes', copy: 'Generate a complete day-by-day itinerary without hours of research.' },
  { title: 'Decide together', copy: 'Collect everyone’s preferences and vote on stays, activities and food.' },
  { title: 'Stay on budget', copy: 'Track what everyone paid and see who owes whom, in any currency.' },
  { title: 'No closed doors', copy: 'Restaurants and sights are checked against OpenStreetMap, so the plan skips places shut on the day you go.' },
  { title: 'Routes that make sense', copy: 'See every stop on a map and reorder days to cut travel time.' },
  { title: 'Ready to pack', copy: 'Get a packing list built from your destination, dates and plans.' },
  { title: 'Share without sign-ups', copy: 'Send a read-only link to family or friends, with an optional password.' },
  { title: 'A passport that proves it', copy: 'Photos taken on the trip become location-verified stamps you can share.' },
  { title: 'Everything in one place', copy: 'Itinerary, documents, photos and your calendar, on web, Android and iOS.' },
];

// Example requests, not customer quotes. Replace with real testimonials once you have them.
const stories = [
  { quote: 'Five slow days in Kyoto with my parents. Temples in the morning, good food, and nothing too far on foot.', who: 'Family trip', meta: 'Example request, 5 days' },
  { quote: 'A long weekend in Lisbon for four friends. Viewpoints, seafood, one beach day, and a budget we can split.', who: 'Friends getaway', meta: 'Example request, 3 days' },
  { quote: 'Two weeks around Iceland’s ring road in June. Waterfalls, hot springs and short drives each day.', who: 'Road trip', meta: 'Example request, 14 days' },
];

/* ---------- small building blocks ---------- */

/** Stagger step for reveal items (see Reveal and globals.css). */
const step = (i: number, delayMs = 0) => ({ '--i': i, '--d': `${delayMs}ms` }) as React.CSSProperties;

function CheckDot({ i }: { i?: number }) {
  return (
    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full bg-mint text-white ${i === undefined ? '' : 'r-check'}`} style={i === undefined ? undefined : step(i)}>
      <Check className="h-3 w-3" strokeWidth={3.2} />
    </span>
  );
}

const btnPrimary = 'inline-flex items-center justify-center rounded-[10px] bg-signal px-5 py-2.5 text-sm font-medium text-white shadow-[0_2px_6px_rgb(15_82_70/.25)] hover:bg-signal-hover';
const btnLight = 'inline-flex items-center justify-center rounded-[10px] bg-white px-5 py-2.5 text-sm font-medium text-ink shadow-[0_1px_3px_rgb(0_0_0/.1),0_0_0_1px_rgb(0_0_0/.05)] hover:bg-fog';

/** Small illustrated place thumbnails for the product mockups. */
const scenes = {
  terrace: ['#6f9a4a', '#a9c47a', '#3f6b2f'],
  coast: ['#7cc0d8', '#e9d9b4', '#2f7fa0'],
  city: ['#e7b48f', '#c56b4a', '#8a4b3a'],
  temple: ['#f3d6a1', '#b5452f', '#5a3426'],
  forest: ['#4f7d4a', '#2f5a36', '#9cbf7d'],
  sunset: ['#f6b26b', '#e06c4f', '#5b3a5e'],
} as const;

function Thumb({ scene, className = 'h-10 w-12' }: { scene: keyof typeof scenes; className?: string }) {
  const [sky, mid, ground] = scenes[scene];
  return (
    <svg viewBox="0 0 48 40" className={`shrink-0 rounded-md ${className}`} aria-hidden>
      <rect width="48" height="40" fill={sky} />
      <circle cx="36" cy="11" r="5" fill="#fff" opacity=".55" />
      <path d="M0 26 14 15l10 8 9-6 15 10v13H0Z" fill={mid} />
      <path d="M0 32c10-5 18-2 26-4s14-4 22-1v13H0Z" fill={ground} />
    </svg>
  );
}

/* ---------- header ---------- */

function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const solid = scrolled || open;
  return (
    <header
      className={`safe-top sticky top-0 z-50 transition-[background-color,box-shadow,backdrop-filter] duration-300 ease-out ${
        solid ? 'bg-white/85 shadow-[0_1px_0_#e6e8e4] backdrop-blur-md' : 'bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between px-5 sm:px-8">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-8 text-[15px] text-ink/70 lg:flex">
          {nav.map((item) => <a key={item.href} href={item.href} className="hover:text-ink">{item.label}</a>)}
        </nav>
        <div className="flex items-center gap-3">
          <Link href="/register" className={`${btnLight} hidden sm:inline-flex`}>Sign up</Link>
          <Link href="/login" className={`${btnPrimary} hidden sm:inline-flex`}>Sign in</Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="grid h-10 w-10 place-items-center rounded-full border border-line bg-white lg:hidden"
          >
            {open ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
          </button>
        </div>
      </div>
      {open && (
        <div id="mobile-menu" className="origin-top animate-menu-in border-t border-line bg-white px-5 pb-6 pt-2 lg:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {nav.map((item) => (
              <a key={item.href} href={item.href} onClick={() => setOpen(false)} className="border-b border-line py-4 text-base">{item.label}</a>
            ))}
          </nav>
          <div className="mt-5 grid gap-3 sm:hidden">
            <Link href="/login" className={`${btnPrimary} py-3.5`}>Sign in</Link>
            <Link href="/register" className={`${btnLight} py-3.5`}>Sign up</Link>
          </div>
        </div>
      )}
    </header>
  );
}

/* ---------- product mockups ---------- */

function ChatPanel({ compact = false, live = false }: { compact?: boolean; live?: boolean }) {
  // live: the hero copy, whose messages arrive one after another as the page loads.
  const arrive = (ms: number) => (live ? { className: 'animate-slide-up', style: { animationDelay: `${ms}ms` } } : {});
  return (
    <div className="flex h-full flex-col rounded-xl bg-white p-3.5 text-[11px] shadow-[0_4px_20px_rgb(0_0_0/.08)]">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1 text-[13px] font-medium">WandrAI assistant <ChevronDown className="h-3.5 w-3.5" /></span>
        <MoreVertical className="h-4 w-4 text-muted" />
      </div>
      <div className="mt-2.5 flex gap-3 text-muted">
        <span className="flex items-center gap-1 rounded-md bg-signal px-2 py-1 text-white"><MessageCircle className="h-3 w-3" /> Chat</span>
        <span className="flex items-center gap-1 py-1"><Search className="h-3 w-3" /> Search</span>
        <span className="flex items-center gap-1 py-1"><Bookmark className="h-3 w-3" /> Saved</span>
      </div>
      <div {...arrive(700)}>
        <p className="mt-3 flex items-center justify-end gap-1.5 font-medium">You <span className="grid h-5 w-5 place-items-center rounded-full bg-[#d8c3a5] text-[8px]">AM</span></p>
        <p className="mt-1.5 rounded-lg bg-fog p-2.5 leading-relaxed text-ink/75">Hi! We’re planning a long weekend in Lisbon, four of us. We love viewpoints, seafood and one lazy beach day. Mid-range budget. Where should we go and stay?</p>
        <div className="mt-1.5 flex justify-end gap-2 text-muted"><Copy className="h-3 w-3" /><Pencil className="h-3 w-3" /></div>
      </div>
      <div {...arrive(1150)}>
      <p className="mt-2 flex items-center gap-1.5 font-medium"><span className="grid h-5 w-5 place-items-center rounded-full border border-line"><Sparkles className="h-2.5 w-2.5" /></span> WandrAI</p>
      <div className="mt-1.5 rounded-lg bg-fog p-2.5 leading-relaxed text-ink/75">
        <p>Here’s a balanced 3-day Lisbon plan:</p>
        <p className="mt-2 flex items-center gap-1 font-medium text-ink"><CalendarDays className="h-3 w-3" /> Day 1: Alfama and the castle</p>
        <ul className="ml-3 mt-1 list-disc space-y-0.5">
          <li>Morning: São Jorge Castle</li>
          <li>Afternoon: Miradouro da Graça</li>
          {!compact && <li>Evening: fado and grilled sardines</li>}
        </ul>
        {!compact && <>
          <p className="mt-2 flex items-center gap-1 font-medium text-ink"><CalendarDays className="h-3 w-3" /> Day 2: Belém</p>
          <ul className="ml-3 mt-1 list-disc space-y-0.5"><li>Jerónimos Monastery, Belém Tower</li><li>Pastéis de Belém, LX Factory</li></ul>
        </>}
      </div>
      </div>
      {!compact && (
        <div className="mt-auto flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-muted">
          <Plus className="h-3.5 w-3.5" /><span className="flex-1 truncate">Ask anything about your trip…</span><Send className="h-3.5 w-3.5" />
        </div>
      )}
    </div>
  );
}

const recDays = [
  { place: 'São Jorge Castle', note: 'Views over the whole city, go early.', scene: 'city' as const },
  { place: 'Miradouro da Graça', note: 'Sunset viewpoint, a short walk away.', scene: 'sunset' as const },
  { place: 'Praia da Rainha', note: 'Small beach in Cascais, 40 min by train.', scene: 'coast' as const },
];

function RecommendationPanel({ live = false }: { live?: boolean }) {
  return (
    <div className="flex h-full flex-col rounded-xl bg-white p-3.5 text-[11px] shadow-[0_4px_20px_rgb(0_0_0/.08)]">
      <p className="flex items-center gap-1.5 font-medium"><Sparkles className="h-3.5 w-3.5 text-signal" /> AI recommendation</p>
      <p className="mt-2.5 text-[13px] font-medium">3 balanced days in Lisbon</p>
      <p className="mt-1 leading-relaxed text-muted">Viewpoints, old neighbourhoods and the coast, in an easy order.</p>
      <p className="mt-3 flex items-center gap-1.5 border-t border-line pt-3 text-muted"><Clock className="h-3.5 w-3.5" /> 16 May 2027</p>
      <div className="mt-2 rounded-lg border border-line p-2.5">
        <p className="font-medium">Day 1</p>
        <p className="text-muted">Highlights and history</p>
        <div className="mt-2 space-y-2">
          {recDays.map((d, i) => (
            <div key={d.place} className={`flex gap-2.5 ${live ? 'animate-slide-up' : ''}`} style={live ? { animationDelay: `${1450 + i * 140}ms` } : undefined}>
              <Thumb scene={d.scene} />
              <div><p className="font-medium">{d.place}</p><p className="text-muted">{d.note}</p></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const lisbonLabels = [{ x: 610, y: 40, text: 'Graça' }, { x: 440, y: 34, text: 'Alfama' }, { x: 700, y: 210, text: 'Baixa' }];

function AppMockup() {
  return (
    <div className="overflow-hidden rounded-[14px] border border-black/10 bg-white text-left shadow-[0_30px_80px_-30px_rgb(15_82_70/.35)]">
      {/* browser chrome */}
      <div className="flex items-center gap-3 border-b border-line bg-[#fbfbfb] px-4 py-2.5">
        <span className="flex gap-1.5" aria-hidden><i className="h-2.5 w-2.5 rounded-full bg-[#ff6159]" /><i className="h-2.5 w-2.5 rounded-full bg-[#ffbd2e]" /><i className="h-2.5 w-2.5 rounded-full bg-[#28c941]" /></span>
        <span className="hidden items-center gap-3 text-muted sm:flex"><PanelLeft className="h-3.5 w-3.5" /><ChevronLeft className="h-3.5 w-3.5" /><ChevronRight className="h-3.5 w-3.5" /></span>
        <span className="mx-auto w-full max-w-md truncate rounded-md bg-fog px-3 py-1 text-center text-[11px] text-muted">wandrai.dhiranreddy.cyou</span>
        <span className="hidden w-[60px] sm:block" aria-hidden />
      </div>

      <div className="flex h-[440px] text-[11px] sm:h-[480px]">
        {/* sidebar */}
        <aside className="hidden w-[190px] shrink-0 flex-col border-r border-line p-3 md:flex">
          <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-ink"><LogoMark size="sm" /><Wordmark size="sm" /></span><PanelLeft className="h-3.5 w-3.5 text-muted" /></div>
          <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-line px-2 py-1.5 text-muted"><Search className="h-3 w-3" /> Search…</div>
          <span className="mt-2.5 rounded-lg bg-signal py-1.5 text-center font-medium text-white">New trip</span>
          <div className="mt-3" />
          <div className="mt-1.5 space-y-0.5">
            {[{ i: MessageCircle, l: 'Travel assistant', a: true }, { i: Map, l: 'My trips', n: '6' }, { i: Globe2, l: 'Explore' }, { i: Stamp, l: 'Passport' }, { i: Bookmark, l: 'Saved' }].map(({ i: Icon, l, a, n }) => (
              <span key={l} className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${a ? 'bg-mint-soft font-medium' : 'text-ink/70'}`}>
                <Icon className="h-3.5 w-3.5" />{l}
                {n && <span className="ml-auto text-[10px] text-muted">{n}</span>}
              </span>
            ))}
          </div>
          <p className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[9px] font-medium text-muted">Recent trips <ChevronDown className="h-3 w-3" /></p>
          <div className="mt-1.5 space-y-1.5 text-muted"><p className="truncate">Kyoto in 5 days, spring</p><p className="truncate">Iceland ring road</p><p className="truncate">Weekend in Lisbon</p></div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* trip bar */}
          <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
            <span className="flex shrink-0 items-center gap-1 text-[13px] font-medium">Weekend in Lisbon <ChevronDown className="h-3.5 w-3.5" /></span>
            <span className="mx-auto hidden items-center divide-x divide-line rounded-lg border border-line lg:flex">
              <span className="flex items-center gap-1 px-2.5 py-1.5"><MapPin className="h-3 w-3" /> Portugal</span>
              <span className="flex items-center gap-1 px-2.5 py-1.5"><CalendarDays className="h-3 w-3" /> 16–18 May</span>
              <span className="flex items-center gap-1 px-2.5 py-1.5"><Users className="h-3 w-3" /> 4 travelers</span>
              <span className="flex items-center gap-1 px-2.5 py-1.5"><DollarSign className="h-3 w-3" /> 2,200</span>
            </span>
            <span className="ml-auto flex items-center gap-2 lg:ml-0">
              <Bell className="hidden h-3.5 w-3.5 text-muted sm:block" />
              <span className="hidden items-center gap-1 rounded-lg px-2 py-1.5 sm:flex"><UserPlus className="h-3 w-3" /> Invite</span>
              <span className="flex items-center gap-1 rounded-lg bg-signal px-2.5 py-1.5 font-medium text-white"><Plus className="h-3 w-3" /> Create a trip</span>
            </span>
          </div>
          {/* workspace */}
          <div className="relative flex-1 overflow-hidden">
            <MapBackdrop labels={lisbonLabels} />
            <div className="absolute right-3 top-3 hidden gap-1.5 lg:flex"><span className="grid h-7 w-7 place-items-center rounded-full bg-forest text-white"><MapPin className="h-3.5 w-3.5" /></span><span className="grid h-7 w-7 place-items-center rounded-full bg-white shadow"><CloudSun className="h-3.5 w-3.5" /></span></div>
            <div className="absolute inset-3 grid gap-3 sm:inset-y-4 sm:left-6 sm:right-6 sm:grid-cols-2 lg:right-[22%]">
              <ChatPanel live />
              <div className="hidden sm:block"><RecommendationPanel live /></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function GuideMock() {
  const stops = [['09:00', 'São Jorge Castle', 'city'], ['11:30', 'Time Out Market', 'sunset'], ['14:00', 'Jerónimos Monastery', 'temple'], ['16:30', 'Belém Tower', 'coast'], ['19:00', 'Dinner in Bairro Alto', 'city']] as const;
  return (
    <div className="grid w-full max-w-[520px] gap-3 sm:grid-cols-2">
      <div className="hidden sm:block"><ChatPanel compact /></div>
      <div className="rounded-xl bg-white p-3.5 text-[11px] shadow-[0_4px_20px_rgb(0_0_0/.08)]">
        <p className="text-[13px] font-medium">Lisbon road trip guide</p>
        <p className="mt-1 flex gap-2 text-muted"><span>Portugal</span><span>16 May</span><span>4 travelers</span></p>
        <div className="mt-2.5 flex gap-3 border-b border-line text-muted"><span className="border-b-2 border-signal pb-1.5 text-ink">Itinerary</span><span>Calendar</span><span>Files</span></div>
        <p className="mt-2.5 flex items-center justify-between font-medium">Day 1, highlights <ChevronDown className="h-3 w-3" /></p>
        <div className="mt-2 space-y-2">
          {stops.map(([t, p, s], i) => (
            <div key={p} className="r-rise flex items-center gap-2.5" style={step(i, 150)}>
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-signal" />
              <Thumb scene={s} className="h-8 w-9" />
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{p}</p><p className="flex items-center gap-1 text-muted"><Clock className="h-2.5 w-2.5" />{t}</p></div>
              <span className="text-muted">Details</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RouteMock() {
  const maskId = `route-${useId().replace(/:/g, '')}`;
  const route = 'M50 150C100 90 140 120 190 80s120-40 160-50';
  return (
    <div className="w-full max-w-[420px] overflow-hidden rounded-xl bg-white text-[11px] shadow-[0_4px_20px_rgb(0_0_0/.08)]">
      <div className="flex items-center justify-between border-b border-line p-3.5"><p className="text-[13px] font-medium">Day 2 route</p><span className="flex items-center gap-1 text-muted"><CloudSun className="h-3.5 w-3.5" /> 21°C, clear</span></div>
      <div className="relative h-[190px]">
        <MapBackdrop labels={lisbonLabels} />
        <svg viewBox="0 0 400 190" className="absolute inset-0 h-full w-full" aria-hidden>
          <mask id={maskId} maskUnits="userSpaceOnUse">
            <path className="r-draw" d={route} fill="none" stroke="#fff" strokeWidth="8" pathLength={1} strokeDasharray="1" style={step(0, 200)} />
          </mask>
          <path d={route} fill="none" stroke="#0b2e28" strokeWidth="3" strokeDasharray="6 6" strokeLinecap="round" mask={`url(#${maskId})`} />
          {[[50, 150], [190, 80], [350, 30]].map(([x, y], i) => <g key={i} className="r-pop" style={step(0, 150 + i * 620)}><circle cx={x} cy={y} r="11" fill="#0f5246" /><text x={x} y={y + 4} textAnchor="middle" fontSize="11" fill="#fff">{i + 1}</text></g>)}
        </svg>
      </div>
      <div className="space-y-2.5 p-3.5">
        {[['Jerónimos Monastery', '12 min by tram'], ['Belém Tower', '8 min walk'], ['LX Factory', '14:00']].map(([p, leg], i) => (
          <div key={p} className="flex items-center gap-2.5">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-signal text-[10px] text-white">{i + 1}</span>
            <span className="flex-1 font-medium">{p}</span><span className="text-muted">{leg}</span>
          </div>
        ))}
        <p className="r-rise flex items-center gap-2 rounded-lg bg-mint-soft px-2.5 py-2 font-medium text-signal" style={step(0, 1600)}><Check className="h-3.5 w-3.5" /> Day order optimized for walking</p>
      </div>
    </div>
  );
}

function GroupMock() {
  const options = [['Guesthouse in Alfama', 3, 75, 'city'], ['Apartment in Príncipe Real', 1, 25, 'sunset']] as const;
  return (
    <div className="grid w-full max-w-[520px] gap-3 sm:grid-cols-2">
      <div className="hidden sm:block"><ChatPanel compact /></div>
      <div className="space-y-3 text-[11px]">
        <div className="rounded-xl bg-white p-3.5 shadow-[0_4px_20px_rgb(0_0_0/.08)]">
          <p className="flex items-center gap-1.5 font-medium"><Sparkles className="h-3.5 w-3.5 text-signal" /> Group vote</p>
          <p className="mt-2 text-[13px] font-medium">Where should we stay?</p>
          <div className="mt-3 space-y-3">
            {options.map(([name, votes, pct, s]) => (
              <div key={name} className="flex gap-2.5">
                <Thumb scene={s} className="h-9 w-10" />
                <div className="flex-1">
                  <div className="flex justify-between"><span className="font-medium">{name}</span><span className="text-muted">{votes}</span></div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-fog"><div className="r-bar h-1.5 rounded-full bg-signal" style={{ width: `${pct}%`, ...step(0, 250) }} /></div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl bg-white p-3.5 shadow-[0_4px_20px_rgb(0_0_0/.08)]">
          <p className="font-medium">Trip preferences</p>
          <div className="mt-2 flex items-center gap-2">
            <span className="flex -space-x-1.5" aria-hidden>{['#d8c3a5', '#b7d3c6', '#c9c3e6', '#f0c9b5'].map((c, i) => <i key={c} className="r-pop h-6 w-6 rounded-full border-2 border-white" style={{ background: c, ...step(i, 500) }} />)}</span>
            <span className="text-muted">4 of 4 answered</span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">{['Seafood', 'Viewpoints', 'Slow mornings', 'Beach day'].map((t) => <span key={t} className="rounded-full bg-fog px-2 py-1">{t}</span>)}</div>
        </div>
      </div>
    </div>
  );
}

const features = [
  {
    title: 'AI-powered itinerary builder',
    copy: 'Describe the trip in your own words. WandrAI writes a day-by-day plan with real places, times and rough costs, tailored to your pace.',
    points: ['Generates a complete multi-day itinerary', 'Rework any day by asking the assistant', 'Keeps the plan, files and calendar together'],
    mock: GuideMock,
  },
  {
    title: 'Smart routes and weather',
    copy: 'See every stop on a map and let WandrAI reorder your days so you spend less time crossing town and more time there.',
    points: ['Every stop on an interactive map', 'Reorders days to cut travel time', 'Forecast for your destination and dates'],
    mock: RouteMock,
  },
  {
    title: 'Plans your whole group agrees on',
    copy: 'Invite the people you travel with, collect what everyone wants, and settle the big choices together instead of in a group chat.',
    points: ['Short preference questionnaire for each traveler', 'Vote on stays, activities and restaurants', 'Invite travelers by email'],
    mock: GroupMock,
  },
];

/* ---------- sections ---------- */

function Stories() {
  const [index, setIndex] = useState(0);
  const story = stories[index];
  return (
    <section id="stories" className="landing-sky--soft scroll-mt-20 px-5 py-20 sm:px-8 lg:py-28">
      <div className="mx-auto max-w-[1100px] text-center">
        <h2 className="mx-auto max-w-2xl font-serif text-[36px] font-medium leading-[1.1] tracking-[-.02em] sm:text-5xl">Trips that started with one sentence</h2>
        <p className="mx-auto mt-4 max-w-md text-muted">See how a single request turns into an organised, shareable plan.</p>
        <figure className="mt-12 rounded-2xl bg-white px-6 py-10 shadow-[0_10px_40px_-20px_rgb(0_0_0/.2)] sm:px-16 sm:py-14" aria-live="polite">
          <span className="block font-serif text-6xl leading-none text-line" aria-hidden>“</span>
          <blockquote key={`q-${index}`} className="mx-auto mt-2 max-w-3xl animate-slide-up text-lg leading-relaxed sm:text-2xl">{story.quote}</blockquote>
          <figcaption key={`c-${index}`} className="mt-8 animate-fade-in [animation-delay:120ms]">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-mint-soft text-signal"><Sparkles className="h-5 w-5" /></span>
            <span className="mt-3 block font-medium">{story.who}</span>
            <span className="mt-0.5 block text-sm text-muted">{story.meta}</span>
          </figcaption>
        </figure>
        <div className="mt-6 flex justify-center gap-1.5">
          {stories.map((s, i) => (
            <button key={s.who} type="button" onClick={() => setIndex(i)} aria-label={`Show story ${i + 1}`} aria-current={i === index} className="grid h-6 min-w-6 place-items-center px-0.5">
              <span className={`h-2 rounded-full transition-[width,background-color] duration-300 ease-out ${i === index ? 'w-5 bg-signal' : 'w-2 bg-line'}`} />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  const router = useRouter();
  // The iOS and Android apps never show the marketing page.
  useEffect(() => {
    if (Capacitor.isNativePlatform()) router.replace('/dashboard');
  }, [router]);

  return (
    <div className="min-h-screen bg-white text-ink">
      <SiteHeader />

      <main>
        <section id="overview" className="landing-sky scroll-mt-20 px-5 pb-16 pt-14 sm:px-8 sm:pt-20 lg:pb-24">
          <div className="mx-auto max-w-[1200px] text-center">
            <h1 className="mx-auto max-w-3xl animate-rise font-serif text-[44px] font-medium leading-[1.04] tracking-[-.02em] sm:text-6xl lg:text-[72px]">
              Plan less. Wander more.
            </h1>
            <p className="mx-auto mt-5 max-w-xl animate-rise text-[15px] leading-6 text-muted [animation-delay:120ms] sm:text-base">
              Say where you’re going and who’s coming. WandrAI plans the days around what everyone wants, checks the places are open, splits the costs and turns your photos into passport stamps.
            </p>
            <div className="relative mx-auto mt-12 max-w-[1000px] animate-rise [animation-delay:280ms] [animation-duration:1s] sm:mt-14">
              <AppMockup />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-white/90 to-transparent" aria-hidden />
            </div>
          </div>
        </section>

        <section id="features" className="scroll-mt-20 px-5 py-20 sm:px-8 lg:py-24">
          <div className="mx-auto max-w-[1200px]">
            <div className="text-center">
              <h2 className="mx-auto max-w-3xl font-serif text-[36px] font-medium leading-[1.1] tracking-[-.02em] sm:text-5xl">From one sentence to a whole trip</h2>
              <p className="mx-auto mt-4 max-w-xl text-muted">The plan, the group, the money and the memories, kept together from the first idea to the flight home.</p>
            </div>
            <div className="mt-14 space-y-16 lg:mt-20 lg:space-y-10">
              {features.map(({ title, copy, points, mock: Mock }, i) => (
                <article key={title} className="grid items-center gap-8 lg:grid-cols-2 lg:gap-12">
                  <div className={i % 2 ? 'lg:order-last' : ''}>
                    <h3 className="max-w-md font-serif text-[30px] font-medium leading-[1.12] tracking-[-.015em] sm:text-[36px]">{title}</h3>
                    <p className="mt-4 max-w-md leading-7 text-muted">{copy}</p>
                    <ul className="mt-6 space-y-3">
                      {points.map((p) => <li key={p} className="flex items-start gap-3 text-[15px] text-ink/70"><CheckDot />{p}</li>)}
                    </ul>
                  </div>
                  <Reveal className="grid min-h-[320px] place-items-center rounded-2xl bg-fog p-5 sm:min-h-[400px] sm:p-10">
                    <Mock />
                  </Reveal>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="benefits" className="landing-sky--soft scroll-mt-20 px-5 py-20 sm:px-8 lg:py-28">
          <div className="mx-auto max-w-[1200px]">
            <div className="text-center">
              <h2 className="mx-auto max-w-2xl font-serif text-[36px] font-medium leading-[1.1] tracking-[-.02em] sm:text-5xl">Easier than a group chat and a spreadsheet</h2>
              <p className="mx-auto mt-4 max-w-xl text-muted">What changes when the whole trip lives in one place.</p>
            </div>
            <Reveal threshold={0.25} className="mx-auto mt-12 max-w-[640px] rounded-2xl bg-white p-6 shadow-[0_20px_60px_-30px_rgb(0_0_0/.25)] sm:p-8">
              <ul className="divide-y divide-line">
                {benefits.map((b, i) => (
                  <li key={b.title} className="flex items-center justify-between gap-6 py-4">
                    <span><span className="block text-[17px]">{b.title}</span><span className="mt-1 block text-sm leading-6 text-muted">{b.copy}</span></span>
                    <CheckDot i={i + 2} />
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </section>

        <Stories />

        <section className="landing-sky px-5 py-20 sm:px-8 lg:py-28">
          <div className="mx-auto max-w-[1200px] text-center">
            <h2 className="mx-auto max-w-2xl font-serif text-[36px] font-medium leading-[1.1] tracking-[-.02em] sm:text-5xl">Where are you going next?</h2>
            <p className="mx-auto mt-5 max-w-lg text-muted">Create a free account, add the trip and invite the people coming with you.</p>
            <div className="mx-auto mt-9 flex max-w-sm flex-col justify-center gap-3 sm:max-w-none sm:flex-row">
              <Link href="/register" className={`${btnPrimary} px-6 py-3`}>Start planning now</Link>
              <Link href="/get-app" className={`${btnLight} px-6 py-3`}>Get the phone app</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-white px-5 pb-8 pt-14 sm:px-8">
        <div className="mx-auto grid max-w-[1200px] gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-6 text-muted">Group trip planning with an AI that knows what everyone wants. Plan less. Wander more.</p>
          </div>
          <div>
            <p className="text-sm font-medium">Product</p>
            <ul className="mt-4 space-y-3 text-sm text-muted">
              {nav.map((item) => <li key={item.href}><a href={item.href} className="hover:text-ink">{item.label}</a></li>)}
            </ul>
          </div>
          <div>
            <p className="text-sm font-medium">Account</p>
            <ul className="mt-4 space-y-3 text-sm text-muted">
              <li><Link href="/register" className="hover:text-ink">Create account</Link></li>
              <li><Link href="/login" className="hover:text-ink">Sign in</Link></li>
              <li><Link href="/get-app" className="hover:text-ink">Get the app</Link></li>
              <li><a href="mailto:work@dhiranreddy.cyou" className="hover:text-ink">Contact</a></li>
              <li><Link href="/privacy" className="hover:text-ink">Privacy</Link></li>
              <li><Link href="/terms" className="hover:text-ink">Terms</Link></li>
            </ul>
          </div>
        </div>
        <p className="mx-auto mt-12 max-w-[1200px] border-t border-line pt-6 text-xs text-muted">Copyright © {new Date().getFullYear()} WandrAI. AI trip planner.</p>
      </footer>
    </div>
  );
}
