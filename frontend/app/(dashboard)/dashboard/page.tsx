'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { tripService, Trip } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { Plus, Calendar, MapPin, Users as UsersIcon, TrendingUp } from 'lucide-react';
import { format } from 'date-fns';
import { DashboardSkeleton } from '@/components/LoadingSkeleton';

export default function DashboardPage() {
  useEffect(() => {
    logger.componentMount('DashboardPage');
    logger.info('Dashboard loaded', { component: 'DashboardPage' });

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
  if (isLoading) {
    return <DashboardSkeleton />;
  }
  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-400 via-purple-400 to-cyan-400 bg-clip-text text-transparent">Dashboard</h1>
          <p className="text-slate-400 mt-2">Welcome back! Here's an overview of your trips.</p>
        </div>
        <Link
          href="/trips/new"
          className="inline-flex items-center relative group overflow-hidden rounded-xl px-6 py-3.5 font-semibold text-white transition-all shadow-lg hover:shadow-xl hover:scale-105"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-blue-500 via-purple-500 to-cyan-500"></div>
          <div className="absolute inset-0 bg-gradient-to-r from-blue-600 via-purple-600 to-cyan-600 opacity-0 group-hover:opacity-100 transition-opacity"></div>
          <Plus className="w-5 h-5 mr-2 relative z-10" />
          <span className="relative z-10">New Trip</span>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="glass-card rounded-2xl p-6 border border-white/10 hover:border-white/20 transition-all group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-400 mb-2">Total Trips</p>
              <p className="text-4xl font-bold text-white">{trips.length}</p>
            </div>
            <div className="w-14 h-14 bg-gradient-to-br from-blue-500/20 to-blue-600/20 rounded-2xl flex items-center justify-center backdrop-blur-sm group-hover:scale-110 transition-transform">
              <MapPin className="w-7 h-7 text-blue-400" />
            </div>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6 border border-white/10 hover:border-white/20 transition-all group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-400 mb-2">Active Trips</p>
              <p className="text-4xl font-bold text-white">{activeTrips.length}</p>
            </div>
            <div className="w-14 h-14 bg-gradient-to-br from-green-500/20 to-green-600/20 rounded-2xl flex items-center justify-center backdrop-blur-sm group-hover:scale-110 transition-transform">
              <TrendingUp className="w-7 h-7 text-green-400" />
            </div>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6 border border-white/10 hover:border-white/20 transition-all group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-400 mb-2">Upcoming</p>
              <p className="text-4xl font-bold text-white">{upcomingTrips.length}</p>
            </div>
            <div className="w-14 h-14 bg-gradient-to-br from-purple-500/20 to-purple-600/20 rounded-2xl flex items-center justify-center backdrop-blur-sm group-hover:scale-110 transition-transform">
              <Calendar className="w-7 h-7 text-purple-400" />
            </div>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6 border border-white/10 hover:border-white/20 transition-all group">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-400 mb-2">Participants</p>
              <p className="text-4xl font-bold text-white">0</p>
            </div>
            <div className="w-14 h-14 bg-gradient-to-br from-orange-500/20 to-orange-600/20 rounded-2xl flex items-center justify-center backdrop-blur-sm group-hover:scale-110 transition-transform">
              <UsersIcon className="w-7 h-7 text-orange-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Upcoming Trips */}
      <div className="glass-card rounded-2xl border border-white/10">
        <div className="p-6 border-b border-white/10">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold text-white">Upcoming Trips</h2>
            <Link href="/trips" className="text-blue-400 hover:text-blue-300 font-semibold text-sm transition-colors">
              View All
            </Link>
          </div>
        </div>
        <div className="p-6">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : upcomingTrips.length > 0 ? (
            <div className="space-y-4">
              {upcomingTrips.slice(0, 5).map((trip) => (
                <Link
                  key={trip.id}
                  href={`/trips/${trip.id}`}
                  className="flex items-center p-5 rounded-2xl bg-white/5 border border-white/10 hover:border-white/20 hover:bg-white/10 transition-all group backdrop-blur-sm"
                >
                  <div className="flex-shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center relative group-hover:scale-110 transition-transform">
                    <div className="absolute inset-0 bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl blur-md opacity-50"></div>
                    <div className="relative bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl w-full h-full flex items-center justify-center">
                      <MapPin className="w-7 h-7 text-white" />
                    </div>
                  </div>
                  <div className="ml-5 flex-1">
                    <h3 className="text-lg font-semibold text-white group-hover:text-blue-400 transition-colors">
                      {trip.name}
                    </h3>
                    <div className="flex items-center gap-4 mt-1.5 text-sm text-slate-400">
                      <span className="flex items-center">
                        <MapPin className="w-4 h-4 mr-1.5" />
                        {trip.destination}
                      </span>
                      <span className="flex items-center">
                        <Calendar className="w-4 h-4 mr-1.5" />
                        {format(new Date(trip.start_date), 'MMM dd')} - {format(new Date(trip.end_date), 'MMM dd, yyyy')}
                      </span>
                    </div>
                  </div>
                  <div>
                    <span
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold backdrop-blur-sm ${
                        trip.status === 'confirmed'
                          ? 'bg-green-500/20 text-green-300 border border-green-500/30'
                          : 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30'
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
              <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-5 relative">
                <div className="absolute inset-0 bg-gradient-to-br from-blue-500/20 to-purple-600/20 rounded-full blur-xl"></div>
                <div className="relative bg-gradient-to-br from-blue-500/10 to-purple-600/10 rounded-full w-full h-full flex items-center justify-center backdrop-blur-sm">
                  <Calendar className="w-10 h-10 text-slate-400" />
                </div>
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">No upcoming trips</h3>
              <p className="text-slate-400 mb-6">Start planning your next adventure!</p>
              <Link
                href="/trips/new"
                className="inline-flex items-center text-blue-400 hover:text-blue-300 font-semibold transition-colors"
              >
                <Plus className="w-5 h-5 mr-2" />
                Create New Trip
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
