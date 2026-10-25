'use client';

import Link from 'next/link';
import { ArrowRight, CalendarDays, Compass, Map, Sparkles, Users, WalletCards } from 'lucide-react';
import { TravelWorkspaceMap } from '@/components/dashboard/TravelWorkspaceMap';

const features = [
  { icon: Sparkles, title: 'AI itineraries', copy: 'A thoughtful day-by-day plan shaped around your dates, pace and interests.' },
  { icon: Users, title: 'Plan together', copy: 'Invite your people, collect preferences and make shared decisions in one place.' },
  { icon: WalletCards, title: 'Clear budgets', copy: 'Keep costs, contributions and balances visible before and during the trip.' },
  { icon: Map, title: 'Routes that make sense', copy: 'See the journey spatially and avoid wasting time crossing the same ground.' },
];

export default function HomePage() {
  const primaryHref = '/register';

  return (
    <main className="min-h-screen bg-[#f8f8f8] text-[#292928]">
      <nav className="fixed inset-x-0 top-0 z-50 border-b border-black/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-[1440px] items-center justify-between px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 font-semibold"><span className="grid h-10 w-10 place-items-center rounded-full border-2 border-[#292928]"><Compass className="h-5 w-5" /></span>WandrAI</Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/login" className="rounded-xl px-4 py-2.5 text-sm font-semibold hover:bg-[#f8f8f8]">Sign in</Link>
            <Link href={primaryHref} className="inline-flex items-center gap-2 rounded-xl bg-[#c3f832] px-4 py-2.5 text-sm font-semibold text-[#292928] hover:bg-[#b5eb20]">Start planning <ArrowRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </nav>

      <section className="mx-auto grid min-h-screen max-w-[1600px] gap-4 px-3 pb-3 pt-[84px] md:grid-cols-[minmax(360px,.72fr)_1.28fr]">
        <div className="flex flex-col justify-between rounded-[28px] bg-white p-7 sm:p-10 lg:p-14">
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-[#f8f8f8] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.16em]"><Sparkles className="h-3.5 w-3.5" /> AI travel workspace</span>
          <div className="py-16 md:py-10">
            <h1 className="max-w-xl text-5xl font-semibold leading-[.98] tracking-[-.06em] sm:text-6xl xl:text-7xl">Your whole trip.<br />One clear view.</h1>
            <p className="mt-7 max-w-lg text-base leading-7 text-[#73736f] sm:text-lg">Build the route, coordinate the group and keep every decision together—from the first idea to the flight home.</p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href={primaryHref} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#292928] px-6 py-4 text-sm font-semibold text-white">Plan a trip <ArrowRight className="h-4 w-4" /></Link>
              <Link href="#features" className="inline-flex items-center justify-center rounded-2xl border border-black/15 px-6 py-4 text-sm font-semibold">See how it works</Link>
            </div>
          </div>
          <div className="flex items-center gap-5 border-t border-black/10 pt-6 text-xs text-[#777773]"><span>No spreadsheets</span><span>•</span><span>Works offline</span><span>•</span><span>Made for groups</span></div>
        </div>

        <div className="relative min-h-[520px] overflow-hidden rounded-[28px]">
          <TravelWorkspaceMap origin="Your city" destination="Everywhere" />
          <div className="absolute bottom-5 left-5 right-5 rounded-[22px] bg-white p-5 shadow-xl sm:flex sm:items-center sm:justify-between">
            <div><p className="text-xs text-[#777773]">Next adventure</p><p className="mt-1 text-lg font-semibold">Tell us where you want to go</p></div>
            <Link href={primaryHref} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#c3f832] px-5 py-3 text-sm font-semibold sm:mt-0"><CalendarDays className="h-4 w-4" /> Build itinerary</Link>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-[1600px] px-4 py-20 sm:px-8 lg:py-28">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#777773]">Everything connected</p><h2 className="mt-3 text-3xl font-semibold tracking-[-.04em] sm:text-4xl">Planning without the clutter.</h2></div><p className="max-w-md text-sm leading-6 text-[#777773]">The same clean workspace follows you across web, Android and iOS.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{features.map(({ icon: Icon, title, copy }, index) => <article key={title} className="rounded-[24px] border border-black/10 bg-white p-6"><span className={`grid h-11 w-11 place-items-center rounded-2xl ${index === 0 ? 'bg-[#c3f832]' : 'bg-[#f8f8f8]'}`}><Icon className="h-5 w-5" /></span><h3 className="mt-8 text-lg font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-[#777773]">{copy}</p></article>)}</div>
      </section>

      <footer className="border-t border-black/10 bg-white px-5 py-8"><div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-4 text-xs text-[#777773] sm:flex-row"><span>© {new Date().getFullYear()} WandrAI</span><div className="flex gap-5"><Link href="/login">Sign in</Link><Link href="/register">Create account</Link><a href="mailto:hello@wandrai.app">Contact</a></div></div></footer>
    </main>
  );
}
