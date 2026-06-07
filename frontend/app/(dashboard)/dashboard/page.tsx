'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { formatCurrency } from '@/lib/currency';
import { logger } from '@/lib/logger';
import {
  Bell,
  Compass,
  Plus,
  ArrowRight,
  Sparkles,
  Calendar,
  Search,
  Zap,
  MessageSquare,
} from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';

const SUGGESTIONS = [
  {
    icon: Zap,
    title: '✨ AI Recommends',
    description: 'Based on your preferences, this destination would be perfect for you.',
  },
  {
    icon: MessageSquare,
    title: '💬 Chat Tip',
    description: 'Use group voting to decide on activities with your travel group.',
  },
  {
    icon: Calendar,
    title: '📅 Planning Tip',
    description: 'Add buffer days to your itinerary for spontaneous discoveries.',
  },
];

export default function DashboardPage() {
  const [greeting, setGreeting] = useState('');
  const [userName, setUserName] = useState('Traveler');
  const [userCurrency, setUserCurrency] = useState('USD');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    logger.componentMount('DashboardPage');
    const user = authService.getStoredUser();
    if (user) {
      setUserName(user.name || 'Traveler');
      setUserCurrency(user.currency_preference || 'USD');
    }

    const hour = new Date().getHours();
    if (hour < 12) {
      setGreeting('Good morning');
    } else if (hour < 18) {
      setGreeting('Good afternoon');
    } else {
      setGreeting('Good evening');
    }

    return () => logger.componentUnmount('DashboardPage');
  }, []);

  const { data: trips = [], isLoading } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripService.getTrips(),
  });

  const upcomingTrips = trips.filter((trip) => {
    const startDate = new Date(trip.start_date);
    return startDate > new Date() && trip.status !== 'cancelled';
  });

  const handleSearch = () => {
    if (searchQuery.trim()) {
      logger.userAction('Dashboard search', 'Search input', {
        component: 'DashboardPage',
        query: searchQuery,
      });
      toast.success(`Searching for "${searchQuery}"...`);
    }
  };

  const totalBudget = trips.reduce((sum, trip) => sum + (trip.budget || 0), 0);

  return (
    <div className="space-y-10">
      <div className="max-w-7xl mx-auto space-y-10">
        <div className="relative rounded-[2rem] overflow-hidden h-80 bg-slate-900">
          <img
            src="https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1600&q=80"
            alt="Destination"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/50 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-between p-8">
            <div>
              <div className="inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-full px-3.5 py-2 mb-6 text-white text-sm">
                <Sparkles className="w-4 h-4" />
                AI Trip Planner
              </div>
              <h1 className="text-5xl font-semibold text-white leading-tight max-w-xl">Your world, intelligently planned.</h1>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:max-w-2xl">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400" />
                <Input
                  placeholder="Ask me anything…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  className="pl-12 h-14 rounded-3xl bg-white/90 border-0 text-slate-900 placeholder-slate-500"
                />
              </div>
              <Button onClick={handleSearch} className="h-14 rounded-3xl bg-amber-700 px-8 text-white font-semibold hover:bg-amber-800">
                Search
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-8 xl:grid-cols-[1.7fr_0.95fr]">
          <div className="rounded-[2rem] bg-white p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.3em] text-amber-700">{greeting}, {userName.split(' ')[0]}</p>
                <h2 className="mt-3 text-4xl font-semibold text-slate-900">Where to next?</h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link href="/trips/new" className="inline-flex items-center gap-2 rounded-full bg-amber-700 px-6 py-3 text-sm font-semibold text-white hover:bg-amber-800 transition">
                  <Plus className="w-4 h-4" />
                  New Trip
                </Link>
                <Link href="/trips" className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition">
                  <ArrowRight className="w-4 h-4" />
                  My Trips
                </Link>
              </div>
            </div>

            <div className="mt-10 space-y-6">
              <div className="rounded-[2rem] bg-slate-100 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-slate-500">Upcoming Trips</p>
                    <h3 className="mt-3 text-2xl font-semibold text-slate-900">Stay ready for your next getaway</h3>
                  </div>
                  <span className="rounded-full bg-amber-100 px-4 py-2 text-xs font-semibold text-amber-700">
                    {upcomingTrips.length} upcoming
                  </span>
                </div>
              </div>

              {isLoading ? (
                <div className="rounded-[2rem] bg-white p-10 text-center text-slate-500 shadow-sm">Loading trips...</div>
              ) : upcomingTrips.length > 0 ? (
                <div className="space-y-4">
                  {upcomingTrips.slice(0, 4).map((trip) => {
                    const tripDuration = Math.ceil((new Date(trip.end_date).getTime() - new Date(trip.start_date).getTime()) / (1000 * 60 * 60 * 24));
                    const daysUntilStart = Math.max(0, Math.ceil((new Date(trip.start_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)));
                    const progressPercent = Math.min(100, Math.max(0, ((tripDuration - daysUntilStart) / tripDuration) * 100));

                    return (
                      <Link
                        key={trip.id}
                        href={`/trips/${trip.id}`}
                        className="group block overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                      >
                        <div className="p-6">
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-sm text-slate-500">{format(new Date(trip.start_date), 'MMM d')} — {format(new Date(trip.end_date), 'MMM d, yyyy')}</p>
                              <h3 className="mt-3 text-xl font-semibold text-slate-900">{trip.name}</h3>
                            </div>
                            <div className="text-right">
                              <span className="text-lg font-semibold text-amber-700">{daysUntilStart}d</span>
                              <div className="text-xs uppercase tracking-[0.2em] text-slate-500">to go</div>
                            </div>
                          </div>
                          <div className="mt-6">
                            <div className="flex items-center justify-between text-xs text-slate-500">
                              <span>{tripDuration} day trip</span>
                              <span>{Math.round(progressPercent)}% ready</span>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                              <div className="h-full rounded-full bg-gradient-to-r from-amber-600 to-orange-400 transition-all" style={{ width: `${progressPercent}%` }} />
                            </div>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <Card className="rounded-[2rem] border border-slate-200 bg-slate-50 p-10 text-center shadow-sm">
                  <CardContent>
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-200 text-slate-600">
                      <Calendar className="w-8 h-8" />
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900 mb-2">No upcoming trips yet</h3>
                    <p className="text-slate-600 mb-6">Start planning your next adventure today!</p>
                    <Link
                      href="/trips/new"
                      className="inline-flex items-center gap-2 rounded-full bg-amber-700 px-6 py-3 text-sm font-semibold text-white hover:bg-amber-800 transition-colors"
                    >
                      Create Trip
                      <Plus className="w-4 h-4" />
                    </Link>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>

          <aside className="space-y-6">
            <div className="rounded-[2rem] bg-amber-50 p-6 shadow-sm border border-amber-100">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <p className="text-sm uppercase tracking-[0.25em] text-amber-700">AI Suggestions</p>
                  <h3 className="mt-3 text-xl font-semibold text-slate-900">Inspiration for your next trip</h3>
                </div>
                <Sparkles className="w-6 h-6 text-amber-700" />
              </div>
              <div className="space-y-4">
                {SUGGESTIONS.map((suggestion, idx) => {
                  const Icon = suggestion.icon;
                  return (
                    <div key={idx} className="rounded-3xl border border-amber-100 bg-white p-4 shadow-sm">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-3xl bg-amber-100 text-amber-700">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{suggestion.title}</p>
                          <p className="mt-2 text-sm text-slate-600">{suggestion.description}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-[2rem] bg-white p-6 shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <p className="text-sm uppercase tracking-[0.25em] text-slate-500">Stats</p>
                  <h3 className="mt-2 text-xl font-semibold text-slate-900">Your trip overview</h3>
                </div>
              </div>
              <div className="grid gap-4">
                <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Active Trips</p>
                  <p className="mt-2 text-2xl font-semibold text-slate-900">{trips.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length}</p>
                </div>
                <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Total Budget</p>
                  <p className="mt-2 text-2xl font-semibold text-slate-900">{formatCurrency(totalBudget, userCurrency)}</p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <section className="rounded-[2rem] bg-white p-8 shadow-[0_30px_80px_rgba(15,23,42,0.08)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.25em] text-slate-500">Trending Destinations</p>
              <h2 className="mt-3 text-3xl font-semibold text-slate-900">Plan your next destination</h2>
            </div>
            <Link href="/discover" className="text-sm font-semibold text-amber-700 hover:text-amber-800">View all</Link>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Amalfi Coast', sub: 'Italy', image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80' },
              { label: 'Santorini', sub: 'Greece', image: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=80' },
              { label: 'Kyoto', sub: 'Japan', image: 'https://images.unsplash.com/photo-1500534314209-a26a0f6df7d5?auto=format&fit=crop&w=900&q=80' },
              { label: 'Paris', sub: 'France', image: 'https://images.unsplash.com/photo-1491553895911-0055eca6402d?auto=format&fit=crop&w=900&q=80' },
              { label: 'Marrakech', sub: 'Morocco', image: 'https://images.unsplash.com/photo-1500534314209-a26a0f6df7d5?auto=format&fit=crop&w=900&q=80' },
            ].map((destination) => (
              <div key={destination.label} className="group overflow-hidden rounded-[1.75rem] border border-slate-200 bg-slate-50 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                <div className="relative h-48 overflow-hidden">
                  <img src={destination.image} alt={destination.label} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 to-transparent" />
                  <div className="absolute bottom-4 left-4 text-white">
                    <p className="text-sm uppercase tracking-[0.24em]">{destination.sub}</p>
                    <h3 className="text-lg font-semibold">{destination.label}</h3>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
