'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { tripService, Trip } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { Plus, Calendar, MapPin, Users as UsersIcon, TrendingUp, Settings, FileText, Sparkles, ArrowRight } from 'lucide-react';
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
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      <div className="section-padding py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-4xl font-bold text-gray-900 mb-2">
              Welcome back! 👋
            </h1>
            <p className="text-gray-600 text-lg">Here's what's happening with your trips today</p>
          </div>
          <Link
            href="/trips/new"
            className="btn-primary inline-flex items-center gap-2 w-full md:w-auto justify-center"
          >
            <Plus className="w-5 h-5" />
            Create New Trip
          </Link>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Total Trips */}
          <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-6 card-hover">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-indigo-100 rounded-lg flex items-center justify-center">
                <MapPin className="w-6 h-6 text-indigo-600" />
              </div>
              <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full">
                Total
              </span>
            </div>
            <p className="text-3xl font-bold text-gray-900 mb-1">{trips.length}</p>
            <p className="text-sm text-gray-600">Total Trips</p>
          </div>

          {/* Active Trips */}
          <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-6 card-hover">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-green-600" />
              </div>
              <span className="text-xs font-semibold text-green-600 bg-green-50 px-3 py-1 rounded-full">
                Active
              </span>
            </div>
            <p className="text-3xl font-bold text-gray-900 mb-1">{activeTrips.length}</p>
            <p className="text-sm text-gray-600">Active Trips</p>
          </div>

          {/* Upcoming Trips */}
          <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-6 card-hover">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center">
                <Calendar className="w-6 h-6 text-purple-600" />
              </div>
              <span className="text-xs font-semibold text-purple-600 bg-purple-50 px-3 py-1 rounded-full">
                Soon
              </span>
            </div>
            <p className="text-3xl font-bold text-gray-900 mb-1">{upcomingTrips.length}</p>
            <p className="text-sm text-gray-600">Upcoming</p>
          </div>

          {/* Participants */}
          <div className="bg-white rounded-xl shadow-lg border border-gray-100 p-6 card-hover">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-orange-100 rounded-lg flex items-center justify-center">
                <UsersIcon className="w-6 h-6 text-orange-600" />
              </div>
              <span className="text-xs font-semibold text-orange-600 bg-orange-50 px-3 py-1 rounded-full">
                Team
              </span>
            </div>
            <p className="text-3xl font-bold text-gray-900 mb-1">0</p>
            <p className="text-sm text-gray-600">Participants</p>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-gradient-to-r from-indigo-600 via-purple-600 to-blue-600 rounded-xl shadow-xl p-8">
          <div className="flex items-center gap-3 mb-6">
            <Sparkles className="w-6 h-6 text-white" />
            <h2 className="text-2xl font-bold text-white">Quick Actions</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              href="/trips/new"
              className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-lg p-4 hover:bg-white/20 transition-all group"
            >
              <Plus className="w-8 h-8 text-white mb-3 group-hover:scale-110 transition-transform" />
              <h3 className="text-white font-semibold mb-1">Create Trip</h3>
              <p className="text-white/80 text-sm">Start planning a new adventure</p>
            </Link>
            <Link
              href="/trips"
              className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-lg p-4 hover:bg-white/20 transition-all group"
            >
              <FileText className="w-8 h-8 text-white mb-3 group-hover:scale-110 transition-transform" />
              <h3 className="text-white font-semibold mb-1">View All Trips</h3>
              <p className="text-white/80 text-sm">Browse your travel history</p>
            </Link>
            <Link
              href="/settings"
              className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-lg p-4 hover:bg-white/20 transition-all group"
            >
              <Settings className="w-8 h-8 text-white mb-3 group-hover:scale-110 transition-transform" />
              <h3 className="text-white font-semibold mb-1">Settings</h3>
              <p className="text-white/80 text-sm">Manage your preferences</p>
            </Link>
          </div>
        </div>

        {/* Upcoming Trips */}
        <div className="bg-white rounded-xl shadow-lg border border-gray-100">
          <div className="p-6 border-b border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Upcoming Trips</h2>
                <p className="text-gray-600 text-sm mt-1">Your next adventures await</p>
              </div>
              <Link 
                href="/trips" 
                className="text-indigo-600 hover:text-indigo-700 font-semibold text-sm flex items-center gap-1 group"
              >
                View All
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>
          </div>
          <div className="p-6">
            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-10 w-10 border-4 border-indigo-200 border-t-indigo-600"></div>
              </div>
            ) : upcomingTrips.length > 0 ? (
              <div className="space-y-4">
                {upcomingTrips.slice(0, 5).map((trip) => (
                  <Link
                    key={trip.id}
                    href={`/trips/${trip.id}`}
                    className="flex items-center gap-4 p-4 rounded-lg border border-gray-200 hover:border-indigo-300 hover:shadow-md transition-all group bg-gray-50 hover:bg-indigo-50"
                  >
                    <div className="flex-shrink-0 w-14 h-14 bg-gradient-to-br from-indigo-600 to-purple-600 rounded-xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                      <MapPin className="w-7 h-7 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-semibold text-gray-900 group-hover:text-indigo-600 transition-colors truncate">
                        {trip.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-sm text-gray-600">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-indigo-500" />
                          {trip.destination}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-purple-500" />
                          {format(new Date(trip.start_date), 'MMM dd')} - {format(new Date(trip.end_date), 'MMM dd, yyyy')}
                        </span>
                      </div>
                    </div>
                    <div className="flex-shrink-0">
                      <span
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold ${
                          trip.status === 'confirmed'
                            ? 'bg-green-100 text-green-700 border border-green-200'
                            : 'bg-yellow-100 text-yellow-700 border border-yellow-200'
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
                <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-5">
                  <Calendar className="w-10 h-10 text-indigo-600" />
                </div>
                <h3 className="text-xl font-semibold text-gray-900 mb-2">No upcoming trips</h3>
                <p className="text-gray-600 mb-6">Start planning your next adventure today!</p>
                <Link
                  href="/trips/new"
                  className="btn-primary inline-flex items-center gap-2"
                >
                  <Plus className="w-5 h-5" />
                  Create New Trip
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
