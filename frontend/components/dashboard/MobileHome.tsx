'use client';

import Link from 'next/link';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { CalendarDays, ChevronRight, MapPin, Plus, Sparkles } from 'lucide-react';
import type { Trip } from '@/lib/trip-service';
import DynamicImage from '@/components/DynamicImage';
import { tripPhase } from '@/lib/trip-status';

const destinationOf = (trip: Trip) => trip.destinations?.[0] || trip.destination || '';
const titleOf = (trip: Trip) => trip.name || destinationOf(trip) || 'Untitled trip';

function day(value?: string) {
  try { return value ? parseISO(value) : null; } catch { return null; }
}

function dates(trip: Trip) {
  const start = day(trip.start_date);
  const end = day(trip.end_date);
  if (!start || !end) return 'Dates not set';
  return start.getMonth() === end.getMonth() ? `${format(start, 'd')}–${format(end, 'd MMM')}` : `${format(start, 'd MMM')} – ${format(end, 'd MMM')}`;
}

function countdown(trip: Trip) {
  const start = day(trip.start_date);
  if (!start) return 'Up next';
  const n = differenceInCalendarDays(start, new Date());
  if (tripPhase(trip) === 'in_progress' || n <= 0) return 'Happening now';
  if (n === 1) return 'Tomorrow';
  return `In ${n} days`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** Places to start from; each opens a new trip with the destination filled in. */
const IDEAS = [
  { place: 'Udaipur', note: 'Lakes and palaces' },
  { place: 'Goa', note: 'Beaches, long lunches' },
  { place: 'Munnar', note: 'Tea hills, cool air' },
  { place: 'Jaipur', note: 'Forts and bazaars' },
  { place: 'Pondicherry', note: 'Old town by the sea' },
  { place: 'Bali', note: 'Temples and rice fields' },
];

/** Questions that open the assistant already asked. */
const PROMPTS = ['Plan a weekend away', 'What should I pack?', 'Cheap places to visit', 'Best time to travel'];

interface MobileHomeProps {
  firstName: string;
  initial: string;
  trips: Trip[];
  loading: boolean;
  /** Opens the assistant, optionally asking a question straight away. */
  onAsk: (prompt?: string) => void;
}

/**
 * Home on phones: a greeting, a way to ask the assistant, the next trip as a photo card and
 * a rail of the other trips, all on one screen. Wider screens keep the assistant-and-map workspace.
 */
export function MobileHome({ firstName, initial, trips, loading, onAsk }: MobileHomeProps) {
  const upcoming = trips.filter((t) => tripPhase(t) !== 'completed' && tripPhase(t) !== 'cancelled');
  const next = upcoming[0];
  const others = trips.filter((t) => t.id !== next?.id).slice(0, 10);

  return (
    // One screen, sized to the phone: the greeting stays put and the trip photo takes whatever
    // height is left between it and the tab bar. Very short phones scroll as a fallback.
    <div className="safe-top flex h-[calc(100dvh-3.75rem-max(env(safe-area-inset-bottom,0px),0.35rem))] flex-col overflow-y-auto overscroll-contain md:hidden">
      {/* Greeting */}
      <header className="flex shrink-0 items-end justify-between px-5 pb-3 pt-3">
        <div className="min-w-0">
          <p className="text-[14px] text-neutral-500">{greeting()}</p>
          <h1 className="truncate text-[28px] font-[700] leading-[1.1] tracking-[-0.03em] text-ink">{firstName}</h1>
        </div>
        <Link href="/settings" aria-label="Account settings" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-[16px] font-[700] text-white active:opacity-80">
          {initial}
        </Link>
      </header>

      {/* Ask */}
      <div className="shrink-0 px-5">
        <button
          type="button"
          onClick={() => onAsk()}
          className="flex h-11 w-full items-center gap-2.5 rounded-[14px] bg-white px-4 text-left text-[15px] text-neutral-400 shadow-[0_4px_14px_-6px_rgba(17,17,17,0.14)]"
        >
          <Sparkles className="h-[18px] w-[18px] text-signal" aria-hidden />
          Ask WandrAI anything…
        </button>
      </div>
      <div className="mt-1.5 flex shrink-0 gap-2 overflow-x-auto px-5 py-1.5 no-scrollbar">
        {PROMPTS.map((p) => (
          <button key={p} type="button" onClick={() => onAsk(p)} className="pill">{p}</button>
        ))}
      </div>

      {/* Next trip: fills the free height */}
      <section className="mt-3 flex min-h-[150px] flex-1 flex-col px-5" aria-label="Next trip">
        {loading ? (
          <div className="flex-1 animate-pulse rounded-[22px] bg-black/[0.06]" />
        ) : next ? (
          <Link href={`/trips/${next.id}`} className="relative isolate block flex-1 overflow-hidden rounded-[22px] bg-forest text-white shadow-[0_14px_30px_-14px_rgba(17,17,17,0.45)] active:scale-[0.99]">
            <DynamicImage title={destinationOf(next) || titleOf(next)} destination="" alt="" size="800x500" className="absolute inset-0 -z-10 h-full w-full" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-b from-transparent from-30% to-black/75" />
            <div className="flex h-full flex-col justify-end p-4">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-xs font-[600] backdrop-blur-md">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden /> {countdown(next)}
              </span>
              <h2 className="mt-1.5 line-clamp-2 text-[22px] font-[700] leading-[1.15] tracking-[-0.02em]">{titleOf(next)}</h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-[14px] text-white/80">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">{destinationOf(next) || 'No destination yet'} · {dates(next)}</span>
              </p>
            </div>
          </Link>
        ) : (
          <Link href="/trips/new" className="relative isolate block flex-1 overflow-hidden rounded-[22px] bg-forest text-white shadow-[0_14px_30px_-14px_rgba(17,17,17,0.45)] active:scale-[0.99]">
            <DynamicImage title="Udaipur" destination="" alt="" size="800x500" className="absolute inset-0 -z-10 h-full w-full" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/10 from-20% to-black/80" />
            <div className="flex h-full flex-col justify-end p-4">
              <h2 className="text-[24px] font-[700] leading-[1.1] tracking-[-0.025em]">Plan your first trip</h2>
              <p className="mt-1 max-w-[17rem] text-[14px] leading-snug text-white/80">Say where, when and who. WandrAI writes the days.</p>
              <span className="mt-3 inline-flex h-10 w-fit items-center gap-1.5 rounded-full bg-white px-4 text-[15px] font-[600] text-ink">
                <Plus className="h-4 w-4" aria-hidden /> New trip
              </span>
            </div>
          </Link>
        )}
      </section>

      {/* Your other trips; people without any get places to start from instead. */}
      {others.length > 0 ? (
        <section className="mt-4 shrink-0" aria-labelledby="home-trips">
          <div className="flex items-center justify-between px-5 pb-1">
            <h2 id="home-trips" className="section-title">Your trips</h2>
            <Link href="/trips" className="-mr-2 flex h-9 items-center gap-0.5 px-2 text-[14px] text-neutral-500">See all <ChevronRight className="h-4 w-4" aria-hidden /></Link>
          </div>
          <div className="flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-3 pt-1 no-scrollbar">
            {others.map((trip) => (
              <Link key={trip.id} href={`/trips/${trip.id}`} className="w-[136px] shrink-0 snap-start overflow-hidden rounded-[14px] bg-white shadow-[0_6px_16px_-8px_rgba(17,17,17,0.2)] active:scale-[0.98]">
                <DynamicImage title={destinationOf(trip) || titleOf(trip)} destination="" alt="" className="h-[80px] w-full" />
                <div className="px-3 py-2">
                  <p className="truncate text-[13px] font-[600] leading-snug text-ink">{titleOf(trip)}</p>
                  <p className="text-[12px] text-neutral-500">{dates(trip)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : !loading && (
        <section className="mt-4 shrink-0" aria-labelledby="home-ideas">
          <div className="px-5 pb-1">
            <h2 id="home-ideas" className="section-title">{trips.length ? 'Where to next?' : 'Where to first?'}</h2>
          </div>
          <div className="flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-3 pt-2 no-scrollbar">
            {IDEAS.map(({ place, note }) => (
              <Link key={place} href={`/trips/new?destination=${encodeURIComponent(place)}`} className="relative isolate h-[130px] w-[136px] shrink-0 snap-start overflow-hidden rounded-[16px] bg-forest text-white shadow-[0_8px_20px_-10px_rgba(17,17,17,0.35)] active:scale-[0.98]">
                <DynamicImage title={place} destination="" alt="" className="absolute inset-0 -z-10 h-full w-full" />
                <div className="absolute inset-0 -z-10 bg-gradient-to-b from-transparent from-30% to-black/75" />
                <div className="flex h-full flex-col justify-end p-3">
                  <p className="text-[16px] font-[700] leading-tight tracking-[-0.01em]">{place}</p>
                  <p className="mt-0.5 text-[12px] leading-snug text-white/80">{note}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
