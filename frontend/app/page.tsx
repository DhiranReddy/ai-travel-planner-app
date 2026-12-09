'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Bookmark, Check, ChevronLeft, ChevronRight, CloudSun, Compass, Globe2, Heart, Map, Menu, Send,
  Sparkles, Stamp, Users, WalletCards, X,
} from 'lucide-react';

const nav = [
  { label: 'Overview', href: '#overview' },
  { label: 'Features', href: '#features' },
  { label: 'Benefits', href: '#benefits' },
  { label: 'Examples', href: '#examples' },
];

const benefits = [
  { title: 'Budgets that split themselves', copy: 'Log what everyone paid and see who owes whom, in any currency.' },
  { title: 'Packing lists for the actual trip', copy: 'Get a list built from your destination, dates and plans, then tick it off.' },
  { title: 'Documents in one place', copy: 'Keep tickets, bookings and confirmations next to the itinerary they belong to.' },
  { title: 'Share without sign-ups', copy: 'Send a read-only link to family or friends, with an optional password.' },
  { title: 'Your plan in your calendar', copy: 'Export every day of the itinerary to Google Calendar, Apple Calendar or Outlook.' },
  { title: 'A passport of places you have been', copy: 'Collect a stamp with a photo for every place you visit.' },
  { title: 'On the web, Android and iOS', copy: 'Start a plan on your laptop and pick it up on your phone at the airport.' },
];

const examples = [
  { request: 'Five slow days in Kyoto with my parents. Temples in the morning, good food, nothing too far on foot.', trip: 'Family trip', length: '5 days', icon: Users },
  { request: 'A long weekend in Lisbon for four friends. Viewpoints, seafood, one beach day, and a budget we can split.', trip: 'Friends getaway', length: '3 days', icon: WalletCards },
  { request: 'Two weeks across Iceland’s ring road in June. We want waterfalls, hot springs and short drives each day.', trip: 'Road trip', length: '14 days', icon: Map },
];

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 text-lg font-semibold tracking-[-.02em]">
      <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-ink"><Compass className="h-5 w-5 text-signal" /></span>
      WandrAI
    </Link>
  );
}

function Pill({ icon: Icon, children }: { icon: typeof Sparkles; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-4 py-1.5 text-sm font-medium shadow-[0_1px_2px_rgb(0_0_0/.04)]">
      <Icon className="h-4 w-4" /> {children}
    </span>
  );
}

function CheckDot({ filled = false }: { filled?: boolean }) {
  return (
    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${filled ? 'bg-ink text-signal' : 'bg-signal text-ink'}`}>
      <Check className="h-3.5 w-3.5" strokeWidth={3} />
    </span>
  );
}

function SiteHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-transparent bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between px-5 sm:px-8">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-8 text-[15px] text-ink/80 lg:flex">
          {nav.map((item) => <a key={item.href} href={item.href} className="hover:text-ink">{item.label}</a>)}
        </nav>
        <div className="flex items-center gap-3">
          <Link href="/register" className="hidden rounded-full border border-ink px-5 py-2.5 text-sm font-semibold hover:bg-fog sm:block">Sign up</Link>
          <Link href="/login" className="hidden rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink-soft sm:block">Sign in</Link>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          className="grid h-11 w-11 place-items-center rounded-full border border-line bg-white lg:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        </div>
      </div>
      {open && (
        <div id="mobile-menu" className="border-t border-line bg-white px-5 pb-6 pt-2 lg:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {nav.map((item) => (
              <a key={item.href} href={item.href} onClick={() => setOpen(false)} className="border-b border-line py-4 text-base font-medium">{item.label}</a>
            ))}
          </nav>
          <div className="mt-5 grid gap-3 sm:hidden">
            <Link href="/register" className="rounded-full border border-ink py-3.5 text-center text-sm font-semibold">Sign up</Link>
            <Link href="/login" className="rounded-full bg-ink py-3.5 text-center text-sm font-semibold text-white">Sign in</Link>
          </div>
        </div>
      )}
    </header>
  );
}

function BrowserFrame({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[18px] border border-black/10 bg-white shadow-[0_30px_80px_-30px_rgb(41_41_40/.35)]">
      <div className="flex items-center gap-3 border-b border-line bg-fog px-4 py-3">
        <span className="flex gap-1.5" aria-hidden><i className="h-2.5 w-2.5 rounded-full bg-[#ff6159]" /><i className="h-2.5 w-2.5 rounded-full bg-[#ffbd2e]" /><i className="h-2.5 w-2.5 rounded-full bg-[#28c941]" /></span>
        <span className="mx-auto w-full max-w-sm truncate rounded-md bg-white px-3 py-1 text-center text-[11px] text-muted">{url}</span>
        <span className="w-[42px]" aria-hidden />
      </div>
      {children}
    </div>
  );
}

function RouteMap({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 300" className={className} role="img" aria-label="Map of the day's route with four stops">
      <rect width="400" height="300" fill="#eef1ea" />
      <g fill="#e2e7dc"><path d="M-10 40 90 10l70 40 80-30 60 70-50 60-90 20-40 70-130-20Z" /><path d="m260 150 90-20 60 50-20 130H240l-20-80Z" /></g>
      <path d="M0 210c90-30 150 20 230-20s120-60 170-50" fill="none" stroke="#bcd9e8" strokeWidth="14" />
      <g fill="none" stroke="#fff" strokeWidth="4"><path d="M20 90c80-20 140 30 240 0s110-20 140-10" /><path d="M120 0c10 90-20 160 10 300" /><path d="M300 0c-30 100 20 170-10 300" /></g>
      <path d="M70 230C110 170 120 120 170 110s90 10 130-40 50-30 60-30" fill="none" stroke="#292928" strokeWidth="3.5" strokeDasharray="7 7" strokeLinecap="round" />
      {[[70, 230], [170, 110], [300, 70], [360, 40]].map(([x, y], i) => (
        <g key={i}><circle cx={x} cy={y} r="13" fill="#292928" /><text x={x} y={y + 4.5} textAnchor="middle" fontSize="12" fontWeight="700" fill="#c3f832">{i + 1}</text></g>
      ))}
    </svg>
  );
}

function HeroMockup() {
  return (
    <BrowserFrame url="wandrai.app/trips/lisbon-long-weekend">
      <div className="grid min-h-[420px] grid-cols-1 text-left text-[13px] md:grid-cols-[180px_1fr] lg:grid-cols-[180px_1fr_1.1fr]">
        <aside className="hidden flex-col gap-1 border-r border-line p-4 md:flex">
          <p className="mb-3 flex items-center gap-2 font-semibold"><span className="grid h-6 w-6 place-items-center rounded-md bg-ink"><Compass className="h-3.5 w-3.5 text-signal" /></span>WandrAI</p>
          {[{ i: Map, l: 'My trips', a: true }, { i: Globe2, l: 'Explore' }, { i: Stamp, l: 'Passport' }, { i: Bookmark, l: 'Saved' }].map(({ i: Icon, l, a }) => (
            <span key={l} className={`flex items-center gap-2 rounded-lg px-2.5 py-2 ${a ? 'bg-fog font-semibold' : 'text-muted'}`}><Icon className="h-4 w-4" />{l}</span>
          ))}
        </aside>

        <div className="flex flex-col gap-3 border-line p-4 sm:p-5 lg:border-r">
          <p className="font-semibold">Trip assistant</p>
          <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-ink px-3.5 py-2.5 text-white">A long weekend in Lisbon for four of us. We love viewpoints and seafood.</div>
          <div className="max-w-[90%] rounded-2xl rounded-bl-md bg-fog px-3.5 py-2.5">
            <p className="flex items-center gap-1.5 font-semibold"><Sparkles className="h-3.5 w-3.5" /> Your 3-day plan is ready</p>
            <p className="mt-1 text-muted">Alfama and the castle on day one, Belém on day two, and a beach day in Cascais to finish.</p>
          </div>
          <div className="space-y-2">
            {[['Day 1', 'Alfama, São Jorge Castle, Miradouro da Graça'], ['Day 2', 'Belém Tower, Jerónimos, LX Factory'], ['Day 3', 'Train to Cascais, Praia da Rainha']].map(([d, p]) => (
              <div key={d} className="flex items-start gap-3 rounded-xl border border-line px-3 py-2.5">
                <span className="rounded-md bg-signal px-1.5 py-0.5 text-[11px] font-bold">{d}</span>
                <span className="text-ink/80">{p}</span>
              </div>
            ))}
          </div>
          <div className="mt-auto flex items-center gap-2 rounded-full border border-line py-1.5 pl-4 pr-1.5 text-muted">
            <span className="flex-1 truncate">Swap day 2 dinner for somewhere local…</span>
            <span className="grid h-7 w-7 place-items-center rounded-full bg-ink"><Send className="h-3.5 w-3.5 text-white" /></span>
          </div>
        </div>

        <div className="relative hidden lg:block">
          <RouteMap className="absolute inset-0 h-full w-full" />
          <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-white px-3 py-1.5 font-semibold shadow-sm"><CloudSun className="h-4 w-4" /> 21°C, clear</div>
          <div className="absolute bottom-4 left-4 right-4 rounded-xl bg-white p-3 shadow-sm">
            <p className="font-semibold">Day 1 route</p>
            <p className="text-muted">4 stops, all walkable</p>
          </div>
        </div>
      </div>
    </BrowserFrame>
  );
}

function ItineraryMock() {
  const stops = [['09:00', 'Senso-ji Temple', 'Arrive before the crowds'], ['12:30', 'Lunch in Nakamise', 'Street food, around ¥1,500'], ['15:00', 'Ueno Park', 'Museums or a walk by the pond'], ['19:00', 'Dinner in Asakusa', 'Tempura, book ahead']];
  return (
    <div className="w-full max-w-[440px] rounded-2xl bg-white p-5 shadow-[0_20px_50px_-25px_rgb(41_41_40/.3)]">
      <div className="flex items-center justify-between">
        <div><p className="text-xs text-muted">Tokyo, day 2</p><p className="font-semibold">Old Tokyo on foot</p></div>
        <span className="flex items-center gap-1 rounded-full bg-signal px-2.5 py-1 text-xs font-semibold"><Sparkles className="h-3 w-3" /> AI plan</span>
      </div>
      <ol className="mt-4 space-y-3">
        {stops.map(([t, p, n]) => (
          <li key={t} className="flex gap-3 text-sm">
            <span className="w-11 shrink-0 pt-0.5 text-xs font-semibold text-muted">{t}</span>
            <span className="flex-1 border-l-2 border-line pl-3"><span className="block font-medium">{p}</span><span className="text-xs text-muted">{n}</span></span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function RouteMock() {
  return (
    <div className="relative w-full max-w-[440px] overflow-hidden rounded-2xl bg-white shadow-[0_20px_50px_-25px_rgb(41_41_40/.3)]">
      <RouteMap className="block h-auto w-full" />
      <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold shadow-sm"><CloudSun className="h-4 w-4" /> 18°C, light breeze</div>
      <div className="flex items-center justify-between gap-3 p-4">
        <div><p className="text-sm font-semibold">Day order optimized</p><p className="text-xs text-muted">Nearby stops grouped into the same day</p></div>
        <span className="grid h-9 w-9 place-items-center rounded-full bg-signal"><Check className="h-4 w-4" strokeWidth={3} /></span>
      </div>
    </div>
  );
}

function GroupMock() {
  const options = [['Guesthouse in Alfama', 3, 75], ['Apartment in Príncipe Real', 1, 25]] as const;
  return (
    <div className="w-full max-w-[440px] space-y-3">
      <div className="rounded-2xl bg-white p-5 shadow-[0_20px_50px_-25px_rgb(41_41_40/.3)]">
        <p className="text-xs text-muted">Group vote</p>
        <p className="font-semibold">Where should we stay?</p>
        <div className="mt-4 space-y-3">
          {options.map(([name, votes, pct]) => (
            <div key={name}>
              <div className="flex justify-between text-sm"><span>{name}</span><span className="text-muted">{votes} {votes === 1 ? 'vote' : 'votes'}</span></div>
              <div className="mt-1.5 h-2 rounded-full bg-fog"><div className="h-2 rounded-full bg-ink" style={{ width: `${pct}%` }} /></div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_20px_50px_-25px_rgb(41_41_40/.3)]">
        <span className="flex -space-x-2" aria-hidden>
          {['AM', 'JS', 'RK', 'LT'].map((n, i) => <span key={n} className={`grid h-8 w-8 place-items-center rounded-full border-2 border-white text-[10px] font-bold ${i === 0 ? 'bg-signal' : 'bg-fog'}`}>{n}</span>)}
        </span>
        <p className="text-sm"><span className="font-semibold">4 of 4</span> <span className="text-muted">answered the trip questionnaire</span></p>
      </div>
    </div>
  );
}

const features = [
  {
    title: 'AI itinerary builder',
    copy: 'Tell WandrAI where you are going, for how long and what you enjoy. It writes a day-by-day plan with real places, times and rough costs.',
    points: ['Day-by-day plans with times and places', 'Regenerate or rework any part of the plan', 'Ask the trip assistant to change things in plain words'],
    mock: ItineraryMock,
  },
  {
    title: 'Smart routes and weather',
    copy: 'See every stop on a map and let WandrAI reorder your days so you spend less time crossing town and more time there.',
    points: ['Every stop on an interactive map', 'Optimize the order of your days', 'Forecast for your destination and dates'],
    mock: RouteMock,
  },
  {
    title: 'Plans your whole group agrees on',
    copy: 'Invite the people you travel with, find out what they want, and settle the big choices together instead of in a group chat.',
    points: ['Invite travelers by email', 'Collect preferences with a short questionnaire', 'Vote on stays, activities and restaurants'],
    mock: GroupMock,
  },
];

function Examples() {
  const [index, setIndex] = useState(0);
  const example = examples[index];
  const Icon = example.icon;
  const go = (step: number) => setIndex((i) => (i + step + examples.length) % examples.length);

  return (
    <section id="examples" className="scroll-mt-20 px-5 py-20 sm:px-8 lg:py-28">
      <div className="mx-auto max-w-[1000px] text-center">
        <Pill icon={Heart}>Made for every kind of trip</Pill>
        <h2 className="mx-auto mt-5 max-w-2xl text-[32px] font-semibold leading-[1.1] tracking-[-.03em] sm:text-5xl">Trips that start with one sentence</h2>
        <div className="relative mt-12 rounded-[28px] bg-fog p-2 sm:p-3">
          <figure className="rounded-[22px] bg-white px-6 py-10 sm:px-14 sm:py-14" aria-live="polite">
            <span className="text-6xl font-semibold leading-none text-signal [text-shadow:0_1px_0_#292928]" aria-hidden>“</span>
            <blockquote className="mx-auto mt-2 max-w-2xl text-xl font-medium leading-relaxed sm:text-2xl">{example.request}</blockquote>
            <figcaption className="mt-8 flex items-center justify-center gap-3 text-left">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-ink"><Icon className="h-5 w-5 text-signal" /></span>
              <span><span className="block font-semibold">{example.trip}</span><span className="text-sm text-muted">Example request, {example.length}</span></span>
            </figcaption>
          </figure>
        </div>
        <div className="mt-8 flex items-center justify-center gap-5">
          <button type="button" onClick={() => go(-1)} aria-label="Previous example" className="grid h-10 w-10 place-items-center rounded-full border border-line bg-white hover:bg-fog"><ChevronLeft className="h-5 w-5" /></button>
          <div className="flex gap-2">
            {examples.map((e, i) => (
              <button key={e.trip} type="button" onClick={() => setIndex(i)} aria-label={`Show example ${i + 1}`} aria-current={i === index} className={`h-2.5 rounded-full transition-all ${i === index ? 'w-7 bg-ink' : 'w-2.5 bg-line'}`} />
            ))}
          </div>
          <button type="button" onClick={() => go(1)} aria-label="Next example" className="grid h-10 w-10 place-items-center rounded-full border border-line bg-white hover:bg-fog"><ChevronRight className="h-5 w-5" /></button>
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-ink">
      <SiteHeader />

      <main>
        <section id="overview" className="landing-sky scroll-mt-20 px-5 pb-16 pt-14 sm:px-8 sm:pt-20 lg:pb-24">
          <div className="mx-auto max-w-[1240px] text-center">
            <h1 className="mx-auto max-w-4xl text-[40px] font-semibold leading-[1.05] tracking-[-.04em] sm:text-6xl lg:text-[72px]">
              Plan every part of your trip in one place
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-muted sm:text-lg">
              Describe where you want to go. WandrAI builds the day-by-day plan, maps the route and keeps your group, budget and documents together.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/register" className="rounded-full bg-ink px-7 py-3.5 text-sm font-semibold text-white hover:bg-ink-soft">Start planning</Link>
              <a href="#features" className="rounded-full border border-ink/20 bg-white px-7 py-3.5 text-sm font-semibold hover:bg-fog">See how it works</a>
            </div>
            <div className="mx-auto mt-14 max-w-[1100px] sm:mt-16">
              <HeroMockup />
            </div>
          </div>
        </section>

        <section id="features" className="scroll-mt-20 px-5 py-20 sm:px-8 lg:py-28">
          <div className="mx-auto max-w-[1240px]">
            <div className="text-center">
              <Pill icon={Sparkles}>Core features</Pill>
              <h2 className="mx-auto mt-5 max-w-3xl text-[32px] font-semibold leading-[1.1] tracking-[-.03em] sm:text-5xl">Tools that take the busywork out of trip planning</h2>
            </div>
            <div className="mt-16 space-y-20 lg:mt-20 lg:space-y-28">
              {features.map(({ title, copy, points, mock: Mock }, i) => (
                <article key={title} className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
                  <div className={i % 2 ? 'lg:order-last' : ''}>
                    <h3 className="text-[28px] font-semibold leading-tight tracking-[-.02em] sm:text-4xl">{title}</h3>
                    <p className="mt-4 max-w-lg text-base leading-7 text-muted">{copy}</p>
                    <ul className="mt-7 space-y-4">
                      {points.map((p) => <li key={p} className="flex items-center gap-3 text-[15px] font-medium"><CheckDot />{p}</li>)}
                    </ul>
                  </div>
                  <div className="grid min-h-[340px] place-items-center rounded-[28px] bg-fog p-6 sm:min-h-[420px] sm:p-10">
                    <Mock />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="benefits" className="landing-sky landing-sky--soft scroll-mt-20 px-5 py-20 sm:px-8 lg:py-28">
          <div className="mx-auto max-w-[1240px]">
            <div className="text-center">
              <Pill icon={Globe2}>Why travelers use WandrAI</Pill>
              <h2 className="mx-auto mt-5 max-w-3xl text-[32px] font-semibold leading-[1.1] tracking-[-.03em] sm:text-5xl">Everything else your trip needs</h2>
            </div>
            <div className="mx-auto mt-14 max-w-[820px] rounded-[28px] bg-white p-6 shadow-[0_30px_80px_-40px_rgb(41_41_40/.35)] sm:p-10">
              <p className="text-xl font-semibold">What you get:</p>
              <ul className="mt-4 divide-y divide-line">
                {benefits.map((b) => (
                  <li key={b.title} className="flex items-start justify-between gap-5 py-5">
                    <span><span className="block font-semibold">{b.title}</span><span className="mt-1 block text-sm leading-6 text-muted">{b.copy}</span></span>
                    <CheckDot filled />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <Examples />

        <section className="px-5 pb-20 sm:px-8 lg:pb-28">
          <div className="landing-sky mx-auto max-w-[1240px] rounded-[32px] px-6 py-16 text-center sm:py-24">
            <h2 className="mx-auto max-w-3xl text-[32px] font-semibold leading-[1.1] tracking-[-.03em] sm:text-5xl">Your next great trip starts with one sentence</h2>
            <p className="mx-auto mt-5 max-w-xl text-muted">Create a free account and have a full plan to share with your group in minutes.</p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/register" className="rounded-full bg-ink px-7 py-3.5 text-sm font-semibold text-white hover:bg-ink-soft">Start planning now</Link>
              <Link href="/login" className="rounded-full border border-ink/15 bg-white px-7 py-3.5 text-sm font-semibold hover:bg-fog">Sign in</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line px-5 pb-8 pt-14 sm:px-8">
        <div className="mx-auto grid max-w-[1240px] gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm text-sm leading-6 text-muted">An AI travel planner for itineraries, routes, group decisions and shared budgets.</p>
          </div>
          <div>
            <p className="font-semibold">Product</p>
            <ul className="mt-4 space-y-3 text-sm text-muted">
              {nav.map((item) => <li key={item.href}><a href={item.href} className="hover:text-ink">{item.label}</a></li>)}
            </ul>
          </div>
          <div>
            <p className="font-semibold">Account</p>
            <ul className="mt-4 space-y-3 text-sm text-muted">
              <li><Link href="/register" className="hover:text-ink">Create account</Link></li>
              <li><Link href="/login" className="hover:text-ink">Sign in</Link></li>
              <li><a href="mailto:hello@wandrai.app" className="hover:text-ink">Contact</a></li>
            </ul>
          </div>
        </div>
        <p className="mx-auto mt-12 max-w-[1240px] border-t border-line pt-6 text-xs text-muted">© {new Date().getFullYear()} WandrAI. All rights reserved.</p>
      </footer>
    </div>
  );
}
