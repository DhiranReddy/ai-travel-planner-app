'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueries } from '@tanstack/react-query';
import { tripService, Trip } from '@/lib/trip-service';
import { itineraryService, Itinerary } from '@/lib/itinerary-service';
import { logger } from '@/lib/logger';
import { FileText, MapPin, Calendar, ArrowRight, Search, Sparkles } from 'lucide-react';
import { format, parseISO } from 'date-fns';

export default function ItinerariesPage() {
  const [search, setSearch] = useState('');

  useEffect(() => {
    logger.componentMount('ItinerariesPage');
    return () => logger.componentUnmount('ItinerariesPage');
  }, []);

  const { data: trips = [], isLoading: tripsLoading } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripService.getTrips(),
  });

  // Parallel-fetch itineraries for every trip
  const itineraryQueries = useQueries({
    queries: trips.map((trip) => ({
      queryKey: ['itineraries', trip.id],
      queryFn: () => itineraryService.getTripItineraries(trip.id),
      enabled: trips.length > 0,
    })),
  });

  const isLoading = tripsLoading || itineraryQueries.some((q) => q.isLoading);

  // Build flat list: { trip, itinerary }
  const rows: { trip: Trip; itinerary: Itinerary }[] = [];
  itineraryQueries.forEach((q, i) => {
    (q.data ?? []).forEach((it) => rows.push({ trip: trips[i], itinerary: it }));
  });

  const filtered = rows.filter(({ trip }) =>
    trip.name.toLowerCase().includes(search.toLowerCase()) ||
    (trip.destinations?.[0] ?? '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-neutral-950">Itineraries</h1>
          <p className="text-neutral-500 text-sm mt-1">AI-generated day-by-day plans across all your trips</p>
        </div>
        <Link
          href="/trips"
          className="inline-flex items-center gap-2 bg-neutral-950 text-fog px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-800 transition-all shadow-sm"
        >
          <Sparkles className="w-4 h-4" />
          Generate from Trip
        </Link>
      </div>

      {/* Search */}
      <div className="bg-fog rounded-2xl p-4 border border-neutral-200 shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 w-4 h-4" />
          <input
            type="text"
            placeholder="Search by trip or destination…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white/80 border border-neutral-200 rounded-xl text-sm text-neutral-950 placeholder-neutral-400 focus:outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 transition-colors"
          />
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="bg-fog border border-neutral-200 rounded-2xl p-6 animate-pulse">
              <div className="h-4 bg-neutral-200 rounded w-1/3 mb-3" />
              <div className="h-3 bg-neutral-200 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-fog border border-neutral-200 rounded-2xl p-16 text-center shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
          <div className="w-16 h-16 bg-neutral-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <FileText className="w-8 h-8 text-neutral-500" />
          </div>
          <h3 className="text-lg font-semibold text-neutral-950 mb-2">No itineraries yet</h3>
          <p className="text-neutral-500 text-sm mb-6">
            {search ? 'No matches found.' : 'Go to a trip and generate an AI itinerary to see it here.'}
          </p>
          {!search && (
            <Link
              href="/trips"
              className="inline-flex items-center gap-2 bg-neutral-950 text-fog px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-800 transition-all"
            >
              View Trips <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(({ trip, itinerary }) => {
            const days = itinerary.daily_schedule?.length ?? 0;
            const dest = trip.destinations?.[0] ?? trip.destination ?? 'Unknown';
            return (
              <Link
                key={itinerary.id}
                href={`/trips/${trip.id}/itinerary`}
                className="block bg-fog border border-neutral-200 rounded-2xl p-5 hover:bg-white hover:shadow-lg hover:shadow-neutral-900/10 transition-all group"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4 flex-1 min-w-0">
                    <div className="w-10 h-10 bg-neutral-100 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:bg-amber-100 transition-colors">
                      <FileText className="w-5 h-5 text-neutral-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-neutral-950 font-semibold truncate">{trip.name}</h3>
                      <div className="flex flex-wrap items-center gap-3 mt-1 text-sm text-neutral-500">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" />
                          {dest}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          {format(parseISO(trip.start_date), 'MMM d')} – {format(parseISO(trip.end_date), 'MMM d, yyyy')}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className="text-xs text-neutral-600 border border-neutral-200 bg-white/60 rounded-full px-3 py-1">
                      {days} {days === 1 ? 'day' : 'days'}
                    </span>
                    <span className="text-xs text-neutral-600 border border-neutral-200 bg-white/60 rounded-full px-3 py-1">
                      v{itinerary.version ?? 1}
                    </span>
                    <ArrowRight className="w-4 h-4 text-neutral-400 group-hover:text-ink group-hover:translate-x-1 transition-all" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Summary */}
      {!isLoading && filtered.length > 0 && (
        <p className="text-xs text-neutral-500 text-center">
          {filtered.length} itinerar{filtered.length === 1 ? 'y' : 'ies'} across {new Set(filtered.map((r) => r.trip.id)).size} trip{new Set(filtered.map((r) => r.trip.id)).size === 1 ? '' : 's'}
        </p>
      )}
    </div>
  );
}
