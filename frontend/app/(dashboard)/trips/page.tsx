'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { tripService, Trip } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { Plus, Search, Calendar, MapPin, Filter, MoreVertical } from 'lucide-react';
import { format } from 'date-fns';
import { TripListSkeleton } from '@/components/LoadingSkeleton';
import { EmptyState } from '@/components/EmptyState';
import { TripCard } from '@/components/TripCard';

export default function TripsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  useEffect(() => {
    logger.componentMount('TripsPage');
    return () => logger.componentUnmount('TripsPage');
  }, []);

  const { data: trips = [], isLoading } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripService.getTrips(),
  });

  const filteredTrips = trips.filter((trip) => {
    const destination = trip.destinations?.[0] || trip.destination || '';
    const matchesSearch =
      trip.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      destination.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = filterStatus === 'all' || trip.status === filterStatus;
    return matchesSearch && matchesFilter;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-white">My Trips</h1>
          <p className="text-neutral-500 text-sm mt-1">Manage and organize all your travel plans</p>
        </div>
        <Link
          href="/trips/new"
          className="inline-flex items-center gap-2 bg-white text-black px-6 py-3 rounded-full text-sm font-medium hover:bg-neutral-200 transition-all"
        >
          <Plus className="w-4 h-4" />
          New Trip
        </Link>
      </div>

      {/* Filters */}
      <div className="bg-neutral-900 rounded-2xl p-4 border border-neutral-800">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-neutral-600 w-4 h-4" />
            <input
              type="text"
              placeholder="Search trips..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="corporate-input w-full pl-10 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setFilterStatus('all')}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                filterStatus === 'all'
                  ? 'bg-white text-black'
                  : 'bg-transparent text-neutral-500 border border-neutral-700 hover:text-white hover:border-neutral-600'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilterStatus('planning')}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                filterStatus === 'planning'
                  ? 'bg-white text-black'
                  : 'bg-transparent text-neutral-500 border border-neutral-700 hover:text-white hover:border-neutral-600'
              }`}
            >
              Planning
            </button>
            <button
              onClick={() => setFilterStatus('confirmed')}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                filterStatus === 'confirmed'
                  ? 'bg-white text-black'
                  : 'bg-transparent text-neutral-500 border border-neutral-700 hover:text-white hover:border-neutral-600'
              }`}
            >
              Confirmed
            </button>
            <button
              onClick={() => setFilterStatus('completed')}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                filterStatus === 'completed'
                  ? 'bg-white text-black'
                  : 'bg-transparent text-neutral-500 border border-neutral-700 hover:text-white hover:border-neutral-600'
              }`}
            >
              Completed
            </button>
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
              <TripCard key={trip.id} trip={trip} />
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
