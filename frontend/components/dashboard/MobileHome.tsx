'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { CalendarDays, ChevronRight, MapPin, Plus, Sparkles } from 'lucide-react';
import type { Trip } from '@/lib/trip-service';
import { exploreService } from '@/lib/explore-service';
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
 * Home on phones: a greeting, a way to ask the assistant, the next trip as a photo card,
 * then rails of the other trips and of plans people have published. Wider screens keep
 * the assistant-and-map workspace.
 */
export function MobileHome({ firstName, initial, trips, loading, onAsk }: MobileHomeProps) {
  const upcoming = trips.filter((t) => tripPhase(t) !== 'completed' && tripPhase(t) !== 'cancelled');
  const next = upcoming[0];
  const others = trips.filter((t) => t.id !== next?.id).slice(0, 10);

  const { data: explore } = useQuery({
    queryKey: ['explore-feed', 'trending'],
    queryFn: () => exploreService.getFeed({ sort_by: 'trending', limit: 4 }),
    staleTime: 5 * 60_000,
  });
  const picks = explore?.items ?? [];

  return (
    <div className="safe-top pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:hidden">
      {/* Home has no top bar: this strip keeps scrolled content from showing behind the status bar. */}
      <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top,0px)] bg-canvas" />
      {/* Greeting */}
      <header className="flex items-end justify-between px-5 pb-4 pt-4">
        <div className="min-w-0">
          <p className="text-[15px] text-neutral-500">{greeting()}</p>
          <h1 className="truncate text-[34px] font-[700] leading-[1.1] tracking-[-0.03em] text-ink">{firstName}</h1>
        </div>
        <Link href="/settings" aria-label="Account settings" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-[17px] font-[700] text-white active:opacity-80">
          {initial}
        </Link>
      </header>

      {/* Ask */}
      <div className="px-5">
        <button
          type="button"
          onClick={() => onAsk()}
          className="flex h-12 w-full items-center gap-2.5 rounded-[14px] bg-white px-4 text-left text-[15px] text-neutral-400 shadow-[0_4px_14px_-6px_rgba(17,17,17,0.14)]"
        >
          <Sparkles className="h-[18px] w-[18px] text-signal" aria-hidden />
          Ask WandrAI anything…
        </button>
      </div>
      <div className="mt-2 flex gap-2 overflow-x-auto px-5 py-1.5 no-scrollbar">
        {PROMPTS.map((p) => (
          <button key={p} type="button" onClick={() => onAsk(p)} className="pill">{p}</button>
        ))}
      </div>

      {/* Next trip */}
      <section className="mt-6 px-5" aria-label="Next trip">
        {loading ? (
          <div className="h-[260px] animate-pulse rounded-[24px] bg-black/[0.06]" />
        ) : next ? (
          <Link href={`/trips/${next.id}`} className="relative isolate block h-[260px] overflow-hidden rounded-[24px] bg-forest text-white shadow-[0_14px_30px_-14px_rgba(17,17,17,0.45)] active:scale-[0.99]">
            <DynamicImage title={destinationOf(next) || titleOf(next)} destination="" alt="" size="800x500" className="absolute inset-0 -z-10 h-full w-full" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-b from-transparent from-30% to-black/75" />
            <div className="flex h-full flex-col justify-end p-5">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-1 text-xs font-[600] backdrop-blur-md">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden /> {countdown(next)}
              </span>
              <h2 className="mt-2 line-clamp-2 text-[26px] font-[700] leading-[1.15] tracking-[-0.02em]">{titleOf(next)}</h2>
              <p className="mt-1 flex items-center gap-1.5 text-[15px] text-white/80">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="truncate">{destinationOf(next) || 'No destination yet'} · {dates(next)}</span>
              </p>
            </div>
          </Link>
        ) : (
          <Link href="/trips/new" className="relative isolate block h-[260px] overflow-hidden rounded-[24px] bg-forest text-white shadow-[0_14px_30px_-14px_rgba(17,17,17,0.45)] active:scale-[0.99]">
            <DynamicImage title="Udaipur" destination="" alt="" size="800x500" className="absolute inset-0 -z-10 h-full w-full" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/10 from-20% to-black/80" />
            <div className="flex h-full flex-col justify-end p-5">
              <h2 className="text-[28px] font-[700] leading-[1.1] tracking-[-0.025em]">Plan your first trip</h2>
              <p className="mt-1.5 max-w-[17rem] text-[15px] leading-snug text-white/80">Say where, when and who. WandrAI writes the days.</p>
              <span className="mt-4 inline-flex h-11 w-fit items-center gap-1.5 rounded-full bg-white px-5 text-[15px] font-[600] text-ink">
                <Plus className="h-4 w-4" aria-hidden /> New trip
              </span>
            </div>
          </Link>
        )}
      </section>

      {/* Other trips */}
      {others.length > 0 && (
        <section className="mt-8" aria-labelledby="home-trips">
          <div className="flex items-center justify-between px-5 pb-3">
            <h2 id="home-trips" className="section-title">Your trips</h2>
            <Link href="/trips" className="-mr-2 flex h-10 items-center gap-0.5 px-2 text-[15px] text-neutral-500">See all <ChevronRight className="h-4 w-4" aria-hidden /></Link>
          </div>
          <div className="flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-3 no-scrollbar">
            {others.map((trip) => (
              <Link key={trip.id} href={`/trips/${trip.id}`} className="w-[150px] shrink-0 snap-start overflow-hidden rounded-[16px] bg-white shadow-[0_6px_16px_-8px_rgba(17,17,17,0.2)] active:scale-[0.98]">
                <DynamicImage title={destinationOf(trip) || titleOf(trip)} destination="" alt="" className="h-[112px] w-full" />
                <div className="px-3 py-2.5">
                  <p className="line-clamp-2 text-[13px] font-[600] leading-snug text-ink">{titleOf(trip)}</p>
                  <p className="mt-0.5 text-[12px] text-neutral-500">{dates(trip)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}


      {/* Places to start from */}
      {!loading && (
        <section className="mt-8" aria-labelledby="home-ideas">
          <div className="px-5 pb-3">
            <h2 id="home-ideas" className="section-title">{trips.length ? 'Where to next?' : 'Where to first?'}</h2>
          </div>
          <div className="flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-3 no-scrollbar">
            {IDEAS.map(({ place, note }) => (
              <Link key={place} href={`/trips/new?destination=${encodeURIComponent(place)}`} className="relative isolate h-[200px] w-[150px] shrink-0 snap-start overflow-hidden rounded-[18px] bg-forest text-white shadow-[0_8px_20px_-10px_rgba(17,17,17,0.35)] active:scale-[0.98]">
                <DynamicImage title={place} destination="" alt="" className="absolute inset-0 -z-10 h-full w-full" />
                <div className="absolute inset-0 -z-10 bg-gradient-to-b from-transparent from-40% to-black/75" />
                <div className="flex h-full flex-col justify-end p-3.5">
                  <p className="text-[17px] font-[700] leading-tight tracking-[-0.01em]">{place}</p>
                  <p className="mt-0.5 text-[12px] leading-snug text-white/80">{note}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Plans from the community */}
      {picks.length > 0 && (
        <section className="mt-6" aria-labelledby="home-explore">
          <div className="flex items-center justify-between px-5 pb-3">
            <h2 id="home-explore" className="section-title">Popular on Explore</h2>
            <Link href="/explore" className="-mr-2 flex h-10 items-center gap-0.5 px-2 text-[15px] text-neutral-500">See all <ChevronRight className="h-4 w-4" aria-hidden /></Link>
          </div>
          <div className="flex snap-x scroll-px-5 gap-3 overflow-x-auto px-5 pb-3 no-scrollbar">
            {picks.map((item) => (
              <Link key={item.id} href={`/explore/${item.id}`} className="relative isolate h-[180px] w-[240px] shrink-0 snap-start overflow-hidden rounded-[18px] bg-forest text-white shadow-[0_8px_20px_-10px_rgba(17,17,17,0.35)] active:scale-[0.98]">
                <DynamicImage title={item.destination} destination={item.destination} alt="" className="absolute inset-0 -z-10 h-full w-full" />
                <div className="absolute inset-0 -z-10 bg-gradient-to-b from-transparent from-35% to-black/75" />
                <div className="flex h-full flex-col justify-end p-4">
                  <p className="text-xs font-[600] text-white/80">{item.duration_days} {item.duration_days === 1 ? 'day' : 'days'} · {item.destinations?.[0] || item.destination}</p>
                  <p className="mt-0.5 line-clamp-2 text-[17px] font-[700] leading-snug tracking-[-0.01em]">{item.title}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
