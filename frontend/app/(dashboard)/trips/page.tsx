'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { Plus, Search, MapPin, ArrowUpDown, ChevronDown, X } from 'lucide-react';
import { authService } from '@/lib/auth-service';
import { TripListSkeleton } from '@/components/LoadingSkeleton';
import { EmptyState } from '@/components/EmptyState';
import { TripCard } from '@/components/TripCard';
import { sortTripsSoonest } from '@/lib/trip-order';
import { tripPhase } from '@/lib/trip-status';

type SortBy = 'soonest' | 'latest' | 'az';

const SORT_LABELS: Record<SortBy, string> = {
  soonest: 'Soonest',
  latest:  'Latest',
  az:      'Name A–Z',
};

export default function TripsPage() {
  const [searchQuery, setSearchQuery]   = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [sortBy, setSortBy]             = useState<SortBy>('soonest');
  const [sortOpen, setSortOpen]         = useState(false);
  // The dashboard layout only renders pages once the stored user is available.
  const [currentUserEmail] = useState(() => authService.getStoredUser()?.email ?? '');

  useEffect(() => {
    logger.componentMount('TripsPage');
    return () => logger.componentUnmount('TripsPage');
  }, []);

  const { data: trips = [], isLoading } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripService.getTrips(),
  });

  const filteredTrips = useMemo(() => {
    const filtered = trips.filter((trip) => {
      const destination = trip.destinations?.[0] || trip.destination || '';
      const matchesSearch =
        trip.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        destination.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesFilter =
        filterStatus === 'all'
          ? true
          : filterStatus === 'active'
          ? ['upcoming', 'in_progress'].includes(tripPhase(trip))
          : tripPhase(trip) === filterStatus;
      return matchesSearch && matchesFilter;
    });

    if (sortBy === 'soonest') return sortTripsSoonest(filtered);
    return [...filtered].sort((a, b) => {
      if (sortBy === 'latest')  return new Date(b.start_date).getTime() - new Date(a.start_date).getTime();
      if (sortBy === 'az')      return a.name.localeCompare(b.name);
      return 0;
    });
  }, [trips, searchQuery, filterStatus, sortBy]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header: phones have the title in the top bar and Create in the tab bar */}
      <div className="hidden items-end justify-between gap-5 md:flex max-md:[&+*]:!mt-0">
        <div>
          <h1 className="font-serif text-4xl text-neutral-950 sm:text-5xl">My trips</h1>
          <p className="mt-2 text-sm text-neutral-500">Everything you are planning, travelling on or have come home from.</p>
        </div>
        <Link
          href="/trips/new"
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-signal px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-signal-hover"
        >
          <Plus className="w-4 h-4" />
          New trip
        </Link>
      </div>

      {/* Filters + Sort */}
      <div className="md:border-y md:border-line md:py-4">
        <div className="flex flex-col gap-3 md:flex-row md:gap-5">
          {/* Search, and on phones the sort as the phone's own picker beside it. */}
          <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search your trips"
              placeholder="Search by name or place"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-12 w-full rounded-[14px] bg-white pl-10 pr-10 text-sm shadow-[0_4px_14px_-6px_rgba(17,17,17,0.14)] md:shadow-none text-neutral-950 placeholder:text-neutral-500 outline-none transition focus:ring-2 focus:ring-ink/10 md:h-auto md:rounded-full md:border md:border-line md:bg-white md:py-3 md:placeholder:text-neutral-400 md:focus:border-ink [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-neutral-500 transition hover:text-neutral-950 md:right-2 md:h-7 md:w-7 md:hover:bg-neutral-100"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
            <label className="relative grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-white text-ink shadow-[0_4px_14px_-6px_rgba(17,17,17,0.14)] md:hidden">
              <ArrowUpDown className="h-4 w-4" aria-hidden />
              <select
                aria-label={`Sort trips: ${SORT_LABELS[sortBy]}`}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
                className="absolute inset-0 opacity-0"
              >
                {(Object.keys(SORT_LABELS) as SortBy[]).map((s) => <option key={s} value={s}>{SORT_LABELS[s]}</option>)}
              </select>
            </label>
          </div>

          {/* Status filter pills */}
          <div className="-mx-5 -my-1.5 flex items-center gap-2 overflow-x-auto px-5 py-1.5 no-scrollbar md:my-0 md:py-0 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
            {(['all', 'active', 'completed', 'cancelled'] as const).map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={filterStatus === status}
                onClick={() => setFilterStatus(status)}
                className={`inline-flex h-9 shrink-0 items-center px-4 rounded-full text-sm font-medium transition-colors capitalize md:h-10 ${
                  filterStatus === status
                    ? 'bg-ink text-white md:bg-signal'
                    : 'bg-white text-ink shadow-[0_2px_8px_-2px_rgba(17,17,17,0.1)] md:shadow-none md:bg-neutral-100 md:text-neutral-600 md:border md:border-neutral-200 md:hover:bg-white md:hover:text-neutral-950'
                }`}
              >
                {status === 'all' ? 'All' : status === 'active' ? 'Active' : status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}

            {/* Sort dropdown */}
            <div className="relative ml-1 hidden md:block">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={sortOpen}
                aria-label={`Sort trips: ${SORT_LABELS[sortBy]}`}
                onClick={() => setSortOpen((o) => !o)}
                className="flex h-10 items-center gap-2 px-4 rounded-full text-sm font-medium bg-neutral-100 text-neutral-600 border border-neutral-200 hover:bg-white hover:text-neutral-950 transition-colors"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                {SORT_LABELS[sortBy]}
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${sortOpen ? 'rotate-180' : ''}`} />
              </button>
              {sortOpen && (
                <div className="absolute right-0 origin-top-right animate-menu-in top-full mt-2 w-36 bg-white border border-neutral-100 rounded-xl shadow-xl shadow-neutral-900/10 z-10 overflow-hidden">
                  {(Object.keys(SORT_LABELS) as SortBy[]).map((s) => (
                    <button
                      key={s}
                      onClick={() => { setSortBy(s); setSortOpen(false); }}
                      className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${
                        sortBy === s ? 'text-neutral-950 bg-neutral-50' : 'text-neutral-600 hover:text-neutral-950 hover:bg-neutral-50'
                      }`}
                    >
                      {SORT_LABELS[s]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Trips Grid */}
      <div>
        {isLoading ? (
          <TripListSkeleton />
        ) : filteredTrips.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
            {filteredTrips.map((trip) => (
              <TripCard
                key={trip.id}
                trip={trip}
                isOwner={currentUserEmail ? trip.owner_email?.toLowerCase() === currentUserEmail.toLowerCase() : undefined}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={MapPin}
            title={searchQuery || filterStatus !== 'all' ? 'No trips found' : 'No trips yet'}
            description={
              searchQuery || filterStatus !== 'all'
                ? 'Nothing matches that search and filter. Clear them to see all your trips.'
                : 'Add a destination and dates, and WandrAI plans the days for you.'
            }
            actionLabel={searchQuery || filterStatus !== 'all' ? 'Clear filters' : 'New trip'}
            actionHref={searchQuery || filterStatus !== 'all' ? undefined : '/trips/new'}
            onAction={() => { setSearchQuery(''); setFilterStatus('all'); }}
          />
        )}
      </div>
    </div>
  );
}
