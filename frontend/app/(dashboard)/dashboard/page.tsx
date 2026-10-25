'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { differenceInCalendarDays, format, isBefore, parseISO } from 'date-fns';
import { ArrowRight, CalendarDays, ChevronDown, CircleDollarSign, Compass, MoreVertical, Plus, Search, Send, Sparkles } from 'lucide-react';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { Trip, tripService } from '@/lib/trip-service';
import { TravelWorkspaceMap } from '@/components/dashboard/TravelWorkspaceMap';

function destinationOf(trip?: Trip) {
  return trip?.destinations?.[0] || trip?.destination || 'Somewhere new';
}

function dateRange(trip: Trip) {
  try { return `${format(parseISO(trip.start_date), 'MMM d')} – ${format(parseISO(trip.end_date), 'MMM d, yyyy')}`; }
  catch { return 'Dates to be decided'; }
}

function TripRow({ trip, selected, onSelect }: { trip: Trip; selected: boolean; onSelect: () => void }) {
  const destination = destinationOf(trip);
  const days = Math.max(1, differenceInCalendarDays(parseISO(trip.end_date), parseISO(trip.start_date)) + 1);
  return (
    <button onClick={onSelect} className={`w-full rounded-[20px] p-4 text-left transition ${selected ? 'border-[1.5px] border-[#292928] bg-white' : 'border border-transparent bg-[#f8f8f8] hover:border-black/10'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold tracking-[-.015em]">{trip.origin || 'Home'} <ArrowRight className="mx-1 inline h-3.5 w-3.5" /> {destination}</p>
          <p className="mt-1 text-xs text-[#817d76]">{dateRange(trip)}</p>
        </div>
        <span className={`shrink-0 rounded-lg px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide ${trip.status === 'completed' ? 'bg-white text-[#777]' : 'bg-[#c3f832] text-[#292928]'}`}>{trip.status.replaceAll('_', ' ')}</span>
      </div>
      {selected && <div className="mt-4 border-t border-black/10 pt-4">
        <div className="grid grid-cols-3 gap-3">
          <div><p className="text-[10px] text-[#8b877f]">Duration</p><p className="mt-1 text-xs font-semibold">{days} days</p></div>
          <div><p className="text-[10px] text-[#8b877f]">Budget</p><p className="mt-1 text-xs font-semibold">{trip.budget ? `₹${trip.budget.toLocaleString()}` : 'Flexible'}</p></div>
          <div><p className="text-[10px] text-[#8b877f]">Stops</p><p className="mt-1 text-xs font-semibold">{Math.max(1, trip.destinations?.length || 1)}</p></div>
        </div>
        <div className="mt-4 h-1 overflow-hidden rounded-full border border-[#dedede] bg-white"><div className="h-full w-[58%] rounded-full bg-[#c3f832]" /></div>
        <div className="mt-3 flex items-center justify-between"><span className="text-[11px] font-medium text-[#77736c]">Trip plan and details</span><ChevronDown className="h-4 w-4" /></div>
      </div>}
    </button>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [userName] = useState(() => authService.getStoredUser()?.name?.split(' ')[0] || 'Traveller');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [actionsOpen, setActionsOpen] = useState(false);

  useEffect(() => {
    logger.componentMount('DashboardPage');
    return () => logger.componentUnmount('DashboardPage');
  }, []);

  const { data: trips = [], isLoading } = useQuery({ queryKey: ['trips'], queryFn: () => tripService.getTrips() });
  const visibleTrips = useMemo(() => trips.filter((trip) => {
    if (trip.status === 'cancelled') return false;
    let ended = false;
    try { ended = isBefore(parseISO(trip.end_date), new Date()); } catch { ended = trip.status === 'completed'; }
    return tab === 'past' ? ended || trip.status === 'completed' : !ended && trip.status !== 'completed';
  }), [trips, tab]);
  const selected = trips.find((trip) => trip.id === selectedId) || visibleTrips[0] || trips[0];
  const destination = destinationOf(selected);

  const planFromPrompt = () => {
    if (searchQuery.trim()) router.push(`/trips/new?prompt=${encodeURIComponent(searchQuery.trim())}`);
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] overflow-hidden bg-white pb-24 md:h-[calc(100vh-1.5rem)] md:min-h-[650px] md:rounded-[24px] md:pb-0">
      <div className="grid h-full md:grid-cols-[410px_minmax(0,1fr)] xl:grid-cols-[470px_minmax(0,1fr)]">
        <section className="relative z-10 flex min-h-0 flex-col border-r border-black/10 bg-white">
          <div className="px-5 pb-4 pt-6 sm:px-7">
            <div className="flex items-center justify-between">
              <div><p className="text-[11px] font-semibold uppercase tracking-[.15em] text-[#969696]">Welcome, {userName}</p><h1 className="mt-1 text-2xl font-semibold tracking-[-.035em]">Trips</h1></div>
              <div className="relative">
                <button onClick={() => setActionsOpen((open) => !open)} className="grid h-10 w-10 place-items-center rounded-2xl border border-black/10" aria-label="Trip options" aria-expanded={actionsOpen}><MoreVertical className="h-[18px] w-[18px]" /></button>
                {actionsOpen && <div className="absolute right-0 top-12 z-30 w-44 rounded-2xl border border-black/10 bg-white p-1.5 shadow-xl">
                  <Link href="/trips/new" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold hover:bg-[#f8f8f8]"><Plus className="h-4 w-4" /> New trip</Link>
                  <Link href="/explore" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold hover:bg-[#f8f8f8]"><Compass className="h-4 w-4" /> Explore ideas</Link>
                </div>}
              </div>
            </div>
            <div className="mt-5 flex rounded-[18px] bg-[#f8f8f8] p-1">
              {(['upcoming', 'past'] as const).map((value) => <button key={value} onClick={() => setTab(value)} className={`flex-1 rounded-[15px] px-3 py-3 text-xs font-semibold capitalize transition ${tab === value ? 'bg-[#292928] text-white' : 'text-[#777]'}`}>{value}</button>)}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-5 pb-5 sm:px-7">
            {isLoading ? [1, 2, 3].map((item) => <div key={item} className="h-20 animate-pulse rounded-[20px] bg-[#f8f8f8]" />) : visibleTrips.length ? visibleTrips.map((trip) => <TripRow key={trip.id} trip={trip} selected={selected?.id === trip.id} onSelect={() => setSelectedId(trip.id)} />) : <div className="rounded-[22px] border border-dashed border-black/15 p-7 text-center"><Sparkles className="mx-auto h-6 w-6 text-[#292928]" /><p className="mt-3 text-sm font-semibold">No {tab} trips</p><p className="mt-1 text-xs leading-5 text-[#777]">Start with a place, a feeling, or a budget. WandrAI will shape the rest.</p></div>}
          </div>

          <div className="border-t border-black/10 bg-white p-5 sm:px-7">
            <div className="flex items-center rounded-2xl bg-[#f8f8f8] p-1.5">
              <Search className="ml-3 h-4 w-4 shrink-0 text-[#88847d]" />
              <input value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && planFromPrompt()} placeholder="Ask AI to plan a trip…" className="min-w-0 flex-1 bg-transparent px-3 py-2 text-xs outline-none placeholder:text-[#96928a]" />
              <button onClick={planFromPrompt} disabled={!searchQuery.trim()} className="grid h-9 w-9 place-items-center rounded-xl bg-[#c3f832] text-[#292928] disabled:opacity-45" aria-label="Plan trip"><Send className="h-3.5 w-3.5" /></button>
            </div>
          </div>
        </section>

        <section className="relative min-h-[540px] md:min-h-0">
          <TravelWorkspaceMap origin={selected?.origin || 'Your city'} destination={destination} />
          <div className="absolute bottom-4 left-4 right-4 rounded-[22px] border border-black/5 bg-white/95 p-4 shadow-xl backdrop-blur md:bottom-5 md:left-5 md:right-5 md:p-5">
            {selected ? <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="min-w-0"><p className="truncate text-base font-semibold">{selected.name || `${selected.origin} to ${destination}`}</p><p className="mt-1 text-xs text-[#817d76]">{selected.origin} <ArrowRight className="mx-1 inline h-3 w-3" /> {destination}</p></div>
              <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center sm:gap-7">
                <div><p className="flex items-center gap-1 text-[10px] text-[#8c8881]"><CalendarDays className="h-3 w-3" /> Travel dates</p><p className="mt-1 text-xs font-semibold">{dateRange(selected)}</p></div>
                <div><p className="flex items-center gap-1 text-[10px] text-[#8c8881]"><CircleDollarSign className="h-3 w-3" /> Budget</p><p className="mt-1 text-xs font-semibold">{selected.budget ? `₹${selected.budget.toLocaleString()}` : 'Flexible'}</p></div>
                <Link href={`/trips/${selected.id}`} className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl border border-black/15 bg-white px-4 py-3 text-xs font-semibold text-[#292928]">Open trip <ArrowRight className="h-3.5 w-3.5" /></Link>
              </div>
            </div> : <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">Map out your next story</p><p className="mt-1 text-xs text-[#777]">Build a complete, personal itinerary with WandrAI.</p></div><Link href="/trips/new" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#c3f832] px-5 py-3 text-xs font-semibold text-[#292928]"><Plus className="h-4 w-4" /> Plan a trip</Link></div>}
          </div>
        </section>
      </div>
    </div>
  );
}
