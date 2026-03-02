'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueries } from '@tanstack/react-query';
import { tripService, Trip } from '@/lib/trip-service';
import { participantService } from '@/lib/participant-service';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { Plus, Calendar, MapPin, Users as UsersIcon, TrendingUp, Settings, FileText, Sparkles, ArrowRight, Plane } from 'lucide-react';
import { format } from 'date-fns';
import { DashboardSkeleton } from '@/components/LoadingSkeleton';
import { TripCard } from '@/components/TripCard';

export default function DashboardPage() {
  const [greeting, setGreeting] = useState('');
  const [userName, setUserName] = useState('');

  useEffect(() => {
    logger.componentMount('DashboardPage');
    logger.info('Dashboard loaded', { component: 'DashboardPage' });

    // Get user name
    const user = authService.getStoredUser();
    if (user) {
      setUserName(user.name);
    }

    // Set greeting based on time of day
    const hour = new Date().getHours();
    if (hour < 12) {
      setGreeting('Good morning');
    } else if (hour < 18) {
      setGreeting('Good afternoon');
    } else {
      setGreeting('Good evening');
    }

    return () => {
      logger.componentUnmount('DashboardPage');
    };
  }, []);

  const { data: trips = [], isLoading } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripService.getTrips(),
  });

  const upcomingTrips = trips.filter((trip) => {
    const startDate = new Date(trip.start_date);
    return startDate > new Date() && trip.status !== 'cancelled';
  });

  const activeTrips = trips.filter((trip) => trip.status === 'planning' || trip.status === 'confirmed');

  const participantQueries = useQueries({
    queries: trips.map((trip) => ({
      queryKey: ['participants', trip.id],
      queryFn: () => participantService.getTripParticipants(trip.id),
      enabled: trips.length > 0,
    })),
  });

  const totalTravelers = participantQueries.reduce((sum, q) => sum + (q.data?.length ?? 0), 0);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="min-h-screen">
      <div className="space-y-8 animate-fade-in">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold text-white mb-2">
              {greeting}, {userName}
            </h1>
            <p className="text-neutral-500 text-base">Overview of your travel plans and insights</p>
          </div>
          <Link
            href="/trips/new"
            className="inline-flex items-center gap-2 bg-white text-black px-6 py-3 rounded-full text-sm font-medium hover:bg-neutral-200 transition-all w-full md:w-auto justify-center"
          >
            <Plus className="w-4 h-4" />
            Create Trip
          </Link>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Total Trips */}
          <div className="bg-neutral-900 rounded-2xl p-6 border border-neutral-800 hover:border-neutral-700 transition-all animate-slide-up group">
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="w-4 h-4 text-neutral-500" />
              <span className="text-xs text-neutral-500 uppercase tracking-wider">Total Trips</span>
            </div>
            <p className="text-3xl font-semibold text-white mb-1">{trips.length}</p>
            <p className="text-xs text-neutral-600">All destinations</p>
          </div>

          {/* Active Trips */}
          <div className="bg-neutral-900 rounded-2xl p-6 border border-neutral-800 hover:border-neutral-700 transition-all animate-slide-up delay-100 group">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-neutral-500" />
              <span className="text-xs text-neutral-500 uppercase tracking-wider">Active</span>
            </div>
            <p className="text-3xl font-semibold text-white mb-1">{activeTrips.length}</p>
            <p className="text-xs text-neutral-600">In planning</p>
          </div>

          {/* Upcoming Trips */}
          <div className="bg-neutral-900 rounded-2xl p-6 border border-neutral-800 hover:border-neutral-700 transition-all animate-slide-up delay-200 group">
            <div className="flex items-center gap-2 mb-3">
              <Calendar className="w-4 h-4 text-neutral-500" />
              <span className="text-xs text-neutral-500 uppercase tracking-wider">Upcoming</span>
            </div>
            <p className="text-3xl font-semibold text-white mb-1">{upcomingTrips.length}</p>
            <p className="text-xs text-neutral-600">Soon</p>
          </div>

          {/* Participants */}
          <div className="bg-neutral-900 rounded-2xl p-6 border border-neutral-800 hover:border-neutral-700 transition-all animate-slide-up delay-300 group">
            <div className="flex items-center gap-2 mb-3">
              <UsersIcon className="w-4 h-4 text-neutral-500" />
              <span className="text-xs text-neutral-500 uppercase tracking-wider">Travelers</span>
            </div>
            <p className="text-3xl font-semibold text-white mb-1">{totalTravelers}</p>
            <p className="text-xs text-neutral-600">Total</p>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-neutral-900 rounded-2xl p-8 border border-neutral-800 animate-slide-up delay-400">
          <div className="flex items-center gap-3 mb-6">
            <Sparkles className="w-5 h-5 text-neutral-500" />
            <h2 className="text-xl font-semibold text-white">Quick Actions</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              href="/trips/new"
              className="border border-neutral-800 bg-black rounded-xl p-6 hover:border-neutral-700 transition-all group"
            >
              <Plus className="w-6 h-6 text-neutral-500 mb-3 group-hover:text-white transition-colors" />
              <h3 className="text-white font-medium mb-1">Create Trip</h3>
              <p className="text-neutral-600 text-sm">Start planning a new adventure</p>
            </Link>
            <Link
              href="/trips"
              className="border border-neutral-800 bg-black rounded-xl p-6 hover:border-neutral-700 transition-all group"
            >
              <FileText className="w-6 h-6 text-neutral-500 mb-3 group-hover:text-white transition-colors" />
              <h3 className="text-white font-medium mb-1">View All Trips</h3>
              <p className="text-neutral-600 text-sm">Browse your travel history</p>
            </Link>
            <Link
              href="/settings"
              className="border border-neutral-800 bg-black rounded-xl p-6 hover:border-neutral-700 transition-all group"
            >
              <Settings className="w-6 h-6 text-neutral-500 mb-3 group-hover:text-white transition-colors" />
              <h3 className="text-white font-medium mb-1">Settings</h3>
              <p className="text-neutral-600 text-sm">Manage your preferences</p>
            </Link>
          </div>
        </div>

        {/* Upcoming Trips */}
        <div className="bg-neutral-900 rounded-2xl border border-neutral-800 animate-slide-up delay-500">
          <div className="p-6 border-b border-neutral-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Plane className="w-5 h-5 text-neutral-500" />
                <h2 className="text-xl font-semibold text-white">Upcoming Trips</h2>
              </div>
              <Link 
                href="/trips" 
                className="text-sm text-neutral-500 hover:text-white transition-colors flex items-center gap-1 group"
              >
                View All
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </div>
          <div className="p-6">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="relative w-10 h-10">
                  <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-800 border-t-white"></div>
                </div>
              </div>
            ) : upcomingTrips.length > 0 ? (
              <div className="space-y-3">
                {upcomingTrips.slice(0, 5).map((trip) => (
                  <Link
                    key={trip.id}
                    href={`/trips/${trip.id}`}
                    className="flex items-center gap-4 p-4 border border-neutral-800 rounded-xl hover:border-neutral-700 hover:bg-black transition-all group"
                  >
                    <div className="flex-shrink-0 w-12 h-12 bg-neutral-800 rounded-xl flex items-center justify-center group-hover:bg-neutral-700 transition-colors">
                      <MapPin className="w-5 h-5 text-neutral-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-base font-medium text-white truncate">
                        {trip.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 mt-1 text-sm text-neutral-600">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" />
                          {trip.destinations?.[0] || trip.destination || 'Unknown'}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          {format(new Date(trip.start_date), 'MMM dd')} - {format(new Date(trip.end_date), 'MMM dd, yyyy')}
                        </span>
                      </div>
                    </div>
                    <div className="flex-shrink-0">
                      <span
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                          trip.status === 'confirmed'
                            ? 'bg-white text-black border-white'
                            : 'bg-transparent text-neutral-500 border-neutral-700'
                        }`}
                      >
                        {trip.status}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="text-center py-16">
                <div className="w-16 h-16 bg-neutral-800 rounded-full flex items-center justify-center mx-auto mb-5">
                  <Calendar className="w-8 h-8 text-neutral-600" />
                </div>
                <h3 className="text-lg font-medium text-white mb-2">No upcoming trips</h3>
                <p className="text-sm text-neutral-500 mb-6">Start planning your next adventure today!</p>
                <Link
                  href="/trips/new"
                  className="inline-flex items-center gap-2 bg-white text-black px-6 py-3 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors"
                >
                  Create Trip <Plus className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
