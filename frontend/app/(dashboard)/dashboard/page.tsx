'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { toast } from 'sonner';
import { ArrowRight, CalendarDays, ChevronDown, Clock, Loader2, MapPin, Plus, Sparkles, UserPlus, Users, Wallet } from 'lucide-react';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { Trip, tripService } from '@/lib/trip-service';
import { itineraryService } from '@/lib/itinerary-service';
import { useQuestionnaireStatus } from '@/lib/use-questionnaire-status';
import { QuestionnaireRequired } from '@/components/QuestionnaireRequired';
import { mapsService } from '@/lib/maps-service';
import { participantService } from '@/lib/participant-service';
import { AssistantPanel } from '@/components/dashboard/AssistantPanel';
import { MapBackdrop } from '@/components/MapBackdrop';
import DynamicImage from '@/components/DynamicImage';
import { formatCurrency } from '@/lib/currency';
import { sortTripsSoonest } from '@/lib/trip-order';
import { tripPhase } from '@/lib/trip-status';

const TripLocationsMap = dynamic(() => import('@/components/TripLocationsMap'), { ssr: false });

const destinationOf = (trip?: Trip) => trip?.destinations?.[0] || trip?.destination || '';
const tripTitle = (trip: Trip) => trip.name || destinationOf(trip) || 'Untitled trip';

function safeDate(value?: string) {
  try { return value ? parseISO(value) : null; } catch { return null; }
}

function dateRange(trip: Trip) {
  const start = safeDate(trip.start_date);
  const end = safeDate(trip.end_date);
  if (!start || !end) return 'Dates not set';
  return start.getMonth() === end.getMonth() ? `${format(start, 'd')}–${format(end, 'd MMM')}` : `${format(start, 'd MMM')} – ${format(end, 'd MMM')}`;
}

/** Activity costs arrive as free text ("15", "Free", "€10–15"); bare numbers get the user's currency. */
function costLabel(cost?: string) {
  if (!cost) return '';
  const n = Number(cost);
  if (!Number.isFinite(n)) return cost;
  if (n === 0) return 'Free';
  return `about ${formatCurrency(n, authService.getStoredUser()?.currency_preference || 'USD')}`;
}

function isPast(trip: Trip) {
  const phase = tripPhase(trip);
  return phase === 'completed' || phase === 'cancelled';
}

function Chip({ icon: Icon, children }: { icon: typeof MapPin; children: React.ReactNode }) {
  return <span className="flex shrink-0 items-center gap-1.5 px-3 py-1.5"><Icon className="h-3.5 w-3.5 text-muted" />{children}</span>;
}

function TripPicker({ trips, selectedId, onSelect }: { trips: Trip[]; selectedId?: string; onSelect: (id: string) => void }) {
  const upcoming = trips.filter((t) => !isPast(t));
  const past = trips.filter(isPast);
  const group = (label: string, list: Trip[]) => list.length > 0 && (
    <div>
      <p className="mb-2 text-xs text-muted">{label}</p>
      <div className="space-y-1.5">
        {list.map((trip) => (
          <button key={trip.id} type="button" onClick={() => onSelect(trip.id)}
            className={`w-full rounded-xl border p-3 text-left transition ${trip.id === selectedId ? 'border-ink bg-white' : 'border-line hover:bg-fog'}`}>
            <p className="truncate text-sm font-medium">{tripTitle(trip)}</p>
            <p className="mt-0.5 truncate text-xs text-muted">{destinationOf(trip) || 'No destination yet'}, {dateRange(trip)}</p>
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div className="space-y-5">
      {group('Upcoming', upcoming)}
      {group('Past', past)}
      <Link href="/trips/new" className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-line p-3 text-sm text-muted hover:border-ink hover:text-ink"><Plus className="h-4 w-4" /> Plan a new trip</Link>
    </div>
  );
}

function PlanPanel({ trip }: { trip: Trip }) {
  const queryClient = useQueryClient();
  const destination = destinationOf(trip);
  const { data: itineraries, isLoading } = useQuery({
    queryKey: ['itineraries', trip.id],
    queryFn: () => itineraryService.getTripItineraries(trip.id),
  });
  const latest = useMemo(() => [...(itineraries ?? [])].sort((a, b) => b.version - a.version)[0], [itineraries]);
  const questionnaireStatus = useQuestionnaireStatus(trip.id);

  const generate = useMutation({
    mutationFn: () => itineraryService.generateItinerary(trip.id),
    onSuccess: () => {
      toast.success('Your itinerary is ready');
      queryClient.invalidateQueries({ queryKey: ['itineraries', trip.id] });
      queryClient.invalidateQueries({ queryKey: ['map-locations', trip.id] });
    },
    onError: (err: any) => toast.error(err.response?.data?.detail || 'Could not generate the itinerary. Try again in a minute.'),
  });

  const days = latest?.daily_schedule ?? [];
  const firstDate = safeDate(days[0]?.date) ?? safeDate(trip.start_date);

  return (
    <section className="flex h-full min-h-0 flex-col bg-white md:rounded-2xl md:shadow-[0_8px_30px_rgb(0_0_0/.08),0_0_0_1px_rgb(0_0_0/.04)]" aria-label="Trip plan">
      <div className="px-4 pt-4">
        <p className="flex items-center gap-1.5 text-sm font-medium"><Sparkles className="h-4 w-4 text-signal" /> AI recommendation</p>
        <h2 className="mt-3 font-serif text-2xl leading-snug">{latest ? `${days.length}-day plan for ${destination || tripTitle(trip)}` : tripTitle(trip)}</h2>
        <p className="mt-1 text-sm leading-6 text-muted">{trip.description || (destination ? `Places, food and timings for your trip to ${destination}.` : 'Add a destination to get a plan.')}</p>
      </div>

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto border-t border-line px-4 pb-4 pt-3">
        {isLoading ? (
          <div className="space-y-3">{[1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-fog" />)}</div>
        ) : latest ? (
          <>
            {firstDate && <p className="mb-3 flex items-center gap-1.5 text-sm text-muted"><Clock className="h-4 w-4" /> {format(firstDate, 'd MMMM yyyy')}</p>}
            <div className="space-y-3">
              {days.map((day) => (
                <div key={day.day} className="rounded-xl border border-line p-3">
                  <p className="text-sm font-medium">Day {day.day}</p>
                  {day.theme && <p className="text-xs text-muted">{day.theme}</p>}
                  <div className="mt-3 space-y-3">
                    {day.activities.slice(0, STOPS_PER_DAY).map((a, i) => (
                      <div key={`${a.time}-${i}`} className="flex gap-3">
                        <DynamicImage title={a.activity} destination={destination} category={a.activity} className="h-12 w-14 shrink-0 rounded-lg" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium leading-snug">{a.activity}</p>
                          <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted">{[a.time, a.location, costLabel(a.cost)].filter(Boolean).join(', ')}</p>
                        </div>
                      </div>
                    ))}
                    {day.activities.length > STOPS_PER_DAY && (
                      <Link href={`/trips/${trip.id}/itinerary`} className="block text-xs font-medium text-signal hover:underline">
                        {day.activities.length - STOPS_PER_DAY} more {day.activities.length - STOPS_PER_DAY === 1 ? 'stop' : 'stops'} on day {day.day}
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <Link href={`/trips/${trip.id}/itinerary`} className="mt-4 flex items-center justify-center gap-1.5 rounded-xl border border-line py-2.5 text-sm font-medium hover:bg-fog">Open full itinerary <ArrowRight className="h-4 w-4" /></Link>
          </>
        ) : (
          <div className="flex flex-col items-center px-2 py-8 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-mint-soft text-signal"><Sparkles className="h-6 w-6" /></span>
            <p className="mt-4 font-medium">No itinerary yet</p>
            <p className="mt-1 max-w-[260px] text-sm leading-6 text-muted">Generate a day-by-day plan from your dates, destination and preferences.</p>
            {questionnaireStatus.isLoading ? null : questionnaireStatus.answered ? (
              <button type="button" onClick={() => generate.mutate()} disabled={generate.isPending || !destination}
                className="mt-5 inline-flex items-center gap-2 rounded-[10px] bg-signal px-4 py-2.5 text-sm font-medium text-white hover:bg-signal-hover disabled:opacity-60">
                {generate.isPending ? <><Loader2 className="h-4 w-4 animate-spin" /> Writing your plan…</> : <><Sparkles className="h-4 w-4" /> Generate itinerary</>}
              </button>
            ) : (
              <div className="mt-5 w-full"><QuestionnaireRequired tripId={trip.id} hasQuestionnaire={questionnaireStatus.hasQuestionnaire} /></div>
            )}
            {generate.isPending && <p className="mt-2 text-xs text-muted">This usually takes under a minute.</p>}
          </div>
        )}
      </div>
    </section>
  );
}

const SELECTED_TRIP_KEY = 'wandrai_dashboard_trip';
/** Every day gets the same preview: its first stops, then a link to the rest. */
const STOPS_PER_DAY = 3;

export default function DashboardPage() {
  const [user] = useState(() => authService.getStoredUser());
  // The chosen trip survives reloads; a stale id (deleted trip) just falls back to the next one.
  const [selectedId, setSelectedIdState] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : localStorage.getItem(SELECTED_TRIP_KEY),
  );
  const setSelectedId = (id: string) => {
    setSelectedIdState(id);
    localStorage.setItem(SELECTED_TRIP_KEY, id);
  };

  useEffect(() => {
    logger.componentMount('DashboardPage');
    return () => logger.componentUnmount('DashboardPage');
  }, []);

  const { data: allTrips = [], isLoading } = useQuery({ queryKey: ['trips'], queryFn: () => tripService.getTrips() });
  const trips = useMemo(() => sortTripsSoonest(allTrips.filter((t) => t.status !== 'cancelled')), [allTrips]);
  const selected = trips.find((t) => t.id === selectedId) || trips.find((t) => !isPast(t)) || trips[0];

  const { data: participants } = useQuery({
    queryKey: ['participants', selected?.id],
    queryFn: () => participantService.getTripParticipants(selected!.id),
    enabled: !!selected,
  });
  const { data: mapData } = useQuery({
    queryKey: ['map-locations', selected?.id],
    queryFn: () => mapsService.getTripLocations(selected!.id),
    enabled: !!selected,
    refetchInterval: (q) => (q.state.data?.pending && q.state.dataUpdateCount < 12 ? 5000 : false),
  });

  // Phones show one panel at a time.
  const [mobileView, setMobileView] = useState<'assistant' | 'plan'>('assistant');
  const initials = (user?.name || user?.email || 'You').split(' ').map((p) => p[0]).join('').toUpperCase().slice(0, 2);
  const money = (amount: number) => {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: user?.currency_preference || 'USD', maximumFractionDigits: 0 }).format(amount); }
    catch { return amount.toLocaleString(); }
  };
  const days = selected ? Math.max(1, differenceInCalendarDays(safeDate(selected.end_date) ?? new Date(), safeDate(selected.start_date) ?? new Date()) + 1) : 0;
  const travelers = participants?.length || 1;
  const mappable = (mapData?.locations ?? []).filter((l) => typeof l.latitude === 'number' && typeof l.longitude === 'number');

  const tripSwitcher = (className: string) => selected ? (
    <label className={`relative flex min-w-0 items-center ${className}`}>
      <span className="sr-only">Current trip</span>
      <select value={selected.id} onChange={(e) => setSelectedId(e.target.value)} className="h-11 w-full min-w-0 cursor-pointer appearance-none truncate bg-transparent pr-6 outline-none focus:ring-0 md:h-auto">
        {trips.map((t) => <option key={t.id} value={t.id}>{tripTitle(t)}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-0 h-4 w-4 shrink-0" aria-hidden />
    </label>
  ) : null;

  return (
    // Phones: exactly one screen tall, between the top and the tab bar; only the panel inside scrolls.
    <div className="flex h-[calc(100dvh-3.75rem-max(env(safe-area-inset-bottom,0px),0.35rem))] flex-col overflow-hidden md:h-screen md:min-h-[640px]">
      {/* Phone bar: the trip is the title */}
      <div className="safe-top shrink-0 border-b border-line bg-white md:hidden">
        <div className="flex h-14 items-center gap-1 pl-4 pr-1">
          {selected
            ? tripSwitcher('flex-1 font-serif text-[22px] leading-none text-ink')
            : <h1 className="flex-1 font-serif text-[22px] text-ink">{isLoading ? 'Loading…' : 'WandrAI'}</h1>}
          <Link href="/trips/new" aria-label="New trip" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink active:bg-fog">
            <Plus className="h-[22px] w-[22px]" aria-hidden />
          </Link>
          <Link href="/settings" aria-label="Account settings" className="grid h-11 w-11 shrink-0 place-items-center rounded-full">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-forest text-xs font-medium text-white">{initials}</span>
          </Link>
        </div>
        {selected && (
          <div className="flex gap-2 overflow-x-auto px-4 pb-2.5 text-xs text-neutral-700 [scrollbar-width:none]">
            {[
              { icon: MapPin, text: destinationOf(selected) || 'No destination' },
              { icon: CalendarDays, text: `${dateRange(selected)} · ${days} ${days === 1 ? 'day' : 'days'}` },
              { icon: Users, text: `${travelers} ${travelers === 1 ? 'traveller' : 'travellers'}` },
              { icon: Wallet, text: selected.budget ? money(selected.budget) : 'No budget' },
            ].map(({ icon: Icon, text }) => (
              <span key={text} className="flex shrink-0 items-center gap-1.5 rounded-full bg-fog px-3 py-1.5"><Icon className="h-3.5 w-3.5 text-muted" aria-hidden />{text}</span>
            ))}
          </div>
        )}
        <div role="tablist" aria-label="Home view" className="mx-4 mb-3 grid grid-cols-2 rounded-xl bg-fog p-1">
          {([['assistant', 'Assistant'], ['plan', 'Plan']] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mobileView === key}
              onClick={() => setMobileView(key)}
              className={`h-9 rounded-lg text-sm transition-colors ${mobileView === key ? 'bg-white font-medium text-ink shadow-sm' : 'text-neutral-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Trip bar (tablet and up) */}
      <div className="hidden border-b border-line bg-white md:block">
        <div className="flex h-14 items-center gap-3 px-4 md:px-5">
          {selected
            ? tripSwitcher('max-w-[320px] text-[15px] font-medium')
            : <p className="text-[15px] font-medium">{isLoading ? 'Loading trips…' : 'Travel assistant'}</p>}

          {selected && (
            <div className="mx-auto hidden items-center divide-x divide-line rounded-[10px] border border-line text-sm xl:flex">
              <Chip icon={MapPin}>{destinationOf(selected) || 'No destination'}</Chip>
              <Chip icon={CalendarDays}>{dateRange(selected)}</Chip>
              <Chip icon={Users}>{travelers} {travelers === 1 ? 'traveler' : 'travelers'}</Chip>
              <Chip icon={Wallet}>{selected.budget ? money(selected.budget) : 'No budget'}</Chip>
            </div>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-1.5 xl:ml-0">
            {selected && <Link href={`/trips/${selected.id}/participants`} className="flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-sm hover:bg-fog"><UserPlus className="h-4 w-4" /> Invite</Link>}
            {selected && <Link href={`/trips/${selected.id}`} className="flex items-center rounded-[10px] px-3 py-2 text-sm hover:bg-fog">Open trip</Link>}
            <Link href="/trips/new" className="flex items-center gap-1.5 rounded-[10px] bg-signal px-3.5 py-2 text-sm font-medium text-white hover:bg-signal-hover"><Plus className="h-4 w-4" aria-hidden="true" /> New trip</Link>
          </div>
        </div>
        {selected && (
          <div className="flex items-center divide-x divide-line overflow-x-auto border-t border-line text-xs xl:hidden">
            <Chip icon={MapPin}>{destinationOf(selected) || 'No destination'}</Chip>
            <Chip icon={CalendarDays}>{dateRange(selected)}, {days} {days === 1 ? 'day' : 'days'}</Chip>
            <Chip icon={Users}>{travelers}</Chip>
            <Chip icon={Wallet}>{selected.budget ? money(selected.budget) : 'No budget'}</Chip>
          </div>
        )}
      </div>

      {/* Workspace */}
      <div className="relative min-h-0 flex-1">
        <div className="absolute inset-0 hidden md:block">
          {mappable.length > 0 ? <TripLocationsMap locations={mappable} fill /> : <MapBackdrop />}
        </div>
        <div className="relative z-10 grid h-full md:absolute md:gap-4 md:inset-0 md:h-auto md:grid-cols-2 md:p-5 lg:right-auto lg:w-[min(820px,calc(100%-180px))] xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className={`h-full min-h-0 md:h-auto ${mobileView === 'plan' ? 'max-md:hidden' : ''}`}>
            <AssistantPanel
              key={selected?.id ?? 'general'}
              tripId={selected?.id}
              tripName={selected ? tripTitle(selected) : undefined}
              userInitials={initials}
              tripsTab={<TripPicker trips={trips} selectedId={selected?.id} onSelect={setSelectedId} />}
            />
          </div>
          <div className={`h-full min-h-0 md:h-auto ${mobileView === 'assistant' ? 'max-md:hidden' : ''}`}>
            {selected ? <PlanPanel key={selected.id} trip={selected} /> : (
              <section className="flex h-full flex-col items-center justify-center bg-white p-8 text-center md:rounded-2xl md:shadow-[0_8px_30px_rgb(0_0_0/.08),0_0_0_1px_rgb(0_0_0/.04)]">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-mint-soft text-signal"><Sparkles className="h-6 w-6" /></span>
                <h2 className="mt-4 text-lg font-medium">{isLoading ? 'Loading your trips…' : 'Plan your first trip'}</h2>
                {!isLoading && <>
                  <p className="mt-1 max-w-xs text-sm leading-6 text-muted">Tell WandrAI where and when, and get a day-by-day plan you can share with your group.</p>
                  <Link href="/trips/new" className="mt-5 inline-flex items-center gap-1.5 rounded-[10px] bg-signal px-4 py-2.5 text-sm font-medium text-white hover:bg-signal-hover"><Plus className="h-4 w-4" aria-hidden="true" /> New trip</Link>
                </>}
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
