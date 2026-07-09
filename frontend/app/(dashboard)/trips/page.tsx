'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { tripService, Trip } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { Plus, Search, MapPin, ArrowUpDown, ChevronDown } from 'lucide-react';
import { TripListSkeleton } from '@/components/LoadingSkeleton';
import { EmptyState } from '@/components/EmptyState';
import { TripCard } from '@/components/TripCard';

type SortBy = 'soonest' | 'latest' | 'az';

const SORT_LABELS: Record<SortBy, string> = {
  soonest: 'Soonest',
  latest:  'Latest',
  az:      'A → Z',
};

export default function TripsPage() {
  const [searchQuery, setSearchQuery]   = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [sortBy, setSortBy]             = useState<SortBy>('soonest');
  const [sortOpen, setSortOpen]         = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState('');

  useEffect(() => {
    logger.componentMount('TripsPage');
    try {
      const raw = localStorage.getItem('user');
      if (raw) setCurrentUserEmail(JSON.parse(raw).email ?? '');
    } catch {}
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
          ? trip.status !== 'completed' && trip.status !== 'cancelled'
          : trip.status === filterStatus;
      return matchesSearch && matchesFilter;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'soonest') return new Date(a.start_date).getTime() - new Date(b.start_date).getTime();
      if (sortBy === 'latest')  return new Date(b.start_date).getTime() - new Date(a.start_date).getTime();
      if (sortBy === 'az')      return a.name.localeCompare(b.name);
      return 0;
    });
  }, [trips, searchQuery, filterStatus, sortBy]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-neutral-950">My Trips</h1>
          <p className="text-neutral-500 text-sm mt-1">Manage and organize all your travel plans</p>
        </div>
        <Link
          href="/trips/new"
          className="inline-flex items-center gap-2 bg-[#C05C38] text-white px-6 py-3 rounded-full text-sm font-semibold hover:bg-[#A84A28] transition-all shadow-sm"
        >
          <Plus className="w-4 h-4" />
          New Trip
        </Link>
      </div>

      {/* Filters + Sort */}
      <div className="bg-white rounded-2xl p-4 border border-neutral-100 shadow-[0_4px_20px_rgba(87,72,53,0.04)]">
        <div className="flex flex-col md:flex-row gap-4">
          {/* Search */}
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search trips..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-neutral-100 bg-neutral-50 py-3 pl-10 pr-4 text-sm text-neutral-950 placeholder:text-neutral-400 outline-none transition focus:border-[#C05C38] focus:ring-2 focus:ring-[#C05C38]/10"
            />
          </div>

          {/* Status filter pills */}
          <div className="flex flex-wrap gap-2 items-center">
            {(['all', 'active', 'completed', 'cancelled'] as const).map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-colors capitalize ${
                  filterStatus === status
                    ? 'bg-[#C05C38] text-white'
                    : 'bg-neutral-100 text-neutral-600 border border-neutral-200 hover:bg-white hover:text-neutral-950'
                }`}
              >
                {status === 'all' ? 'All' : status === 'active' ? 'Active' : status.charAt(0).toUpperCase() + status.slice(1)}
              </button>
            ))}

            {/* Sort dropdown */}
            <div className="relative ml-1">
              <button
                onClick={() => setSortOpen((o) => !o)}
                className="flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium bg-neutral-100 text-neutral-600 border border-neutral-200 hover:bg-white hover:text-neutral-950 transition-colors"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                {SORT_LABELS[sortBy]}
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${sortOpen ? 'rotate-180' : ''}`} />
              </button>
              {sortOpen && (
                <div className="absolute right-0 top-full mt-2 w-36 bg-white border border-neutral-100 rounded-xl shadow-xl shadow-neutral-900/10 z-10 overflow-hidden">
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
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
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
                ? 'Try adjusting your search or filters'
                : 'Start planning your next adventure!'
            }
            actionLabel={!searchQuery && filterStatus === 'all' ? 'Create Your First Trip' : undefined}
            actionHref={!searchQuery && filterStatus === 'all' ? '/trips/new' : undefined}
          />
        )}
      </div>
    </div>
  );
}
