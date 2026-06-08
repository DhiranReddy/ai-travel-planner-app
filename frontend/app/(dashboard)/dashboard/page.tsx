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
    title: 'AI Recommends',
    description: 'Based on your preferences, this destination would be perfect for you.',
  },
  {
    icon: MessageSquare,
    title: 'Chat Tip',
    description: 'Use group voting to decide on activities with your travel group.',
  },
  {
    icon: Calendar,
    title: 'Planning Tip',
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
    <div className="space-y-8">
      <div className="max-w-7xl mx-auto space-y-10">
        <div className="relative rounded-2xl overflow-hidden min-h-[22rem] bg-stone-900 border border-stone-200 shadow-[0_24px_70px_rgba(87,72,53,0.16)]">
          <img
            src="https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1600&q=80"
            alt="Destination"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-stone-950/72 via-stone-950/42 to-transparent" />
          <div className="absolute inset-0 flex flex-col justify-between p-6 sm:p-8">
            <div>
              <div className="inline-flex items-center gap-2 bg-white/15 border border-white/25 rounded-full px-3.5 py-2 mb-6 text-white text-sm backdrop-blur-sm">
                <Sparkles className="w-4 h-4" />
                AI Trip Planner
              </div>
              <h1 className="text-4xl sm:text-5xl font-semibold text-white leading-tight max-w-xl">Your world, intelligently planned.</h1>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:max-w-2xl">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-400" />
                <Input
                  placeholder="Ask me anything…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  className="pl-12 h-14 rounded-full bg-[#fbf7ef]/95 border-0 text-stone-950 placeholder-stone-500 shadow-sm"
                />
              </div>
              <Button onClick={handleSearch} className="h-14 rounded-full bg-amber-700 px-8 text-white font-medium hover:bg-amber-800">
                Search
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-8 xl:grid-cols-[1.7fr_0.95fr]">
          <div className="rounded-2xl bg-[#fbf7ef] border border-stone-200 p-6 sm:p-8 shadow-[0_18px_50px_rgba(87,72,53,0.10)]">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-sm text-amber-800">{greeting}, {userName.split(' ')[0]}</p>
                <h2 className="mt-3 text-3xl font-semibold text-stone-950">Where to next?</h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Link href="/trips/new" className="inline-flex items-center gap-2 rounded-full bg-stone-950 px-6 py-3 text-sm font-medium text-[#fbf7ef] hover:bg-stone-800 transition">
                  <Plus className="w-4 h-4" />
                  New Trip
                </Link>
                <Link href="/trips" className="inline-flex items-center gap-2 rounded-full border border-stone-300 px-6 py-3 text-sm font-medium text-stone-700 hover:bg-white hover:text-stone-950 transition">
                  <ArrowRight className="w-4 h-4" />
                  My Trips
                </Link>
              </div>
            </div>

            <div className="mt-10 space-y-6">
              <div className="rounded-2xl bg-stone-100/70 border border-stone-200 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-stone-500">Upcoming Trips</p>
                    <h3 className="mt-3 text-2xl font-semibold text-stone-950">Stay ready for your next getaway</h3>
                  </div>
                  <span className="rounded-full bg-amber-100 px-4 py-2 text-xs font-medium text-amber-900">
                    {upcomingTrips.length} upcoming
                  </span>
                </div>
              </div>

              {isLoading ? (
                <div className="rounded-2xl bg-white/70 border border-stone-200 p-10 text-center text-stone-500">Loading trips...</div>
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
                        className="group block overflow-hidden rounded-2xl border border-stone-200 bg-white/75 transition hover:-translate-y-1 hover:bg-white hover:shadow-lg hover:shadow-stone-900/10"
                      >
                        <div className="p-6">
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-sm text-stone-500">{format(new Date(trip.start_date), 'MMM d')} - {format(new Date(trip.end_date), 'MMM d, yyyy')}</p>
                              <h3 className="mt-3 text-xl font-semibold text-stone-950">{trip.name}</h3>
                            </div>
                            <div className="text-right">
                              <span className="text-lg font-semibold text-amber-800">{daysUntilStart}d</span>
                              <div className="text-xs text-stone-500">to go</div>
                            </div>
                          </div>
                          <div className="mt-6">
                            <div className="flex items-center justify-between text-xs text-stone-500">
                              <span>{tripDuration} day trip</span>
                              <span>{Math.round(progressPercent)}% ready</span>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200">
                              <div className="h-full rounded-full bg-amber-700 transition-all" style={{ width: `${progressPercent}%` }} />
                            </div>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <Card className="rounded-2xl border border-stone-200 bg-white/70 p-10 text-center shadow-none">
                  <CardContent>
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-stone-100 text-stone-500">
                      <Calendar className="w-8 h-8" />
                    </div>
                    <h3 className="text-lg font-semibold text-stone-950 mb-2">No upcoming trips yet</h3>
                    <p className="text-stone-500 mb-6">Start planning your next adventure today.</p>
                    <Link
                      href="/trips/new"
                      className="inline-flex items-center gap-2 rounded-full bg-stone-950 px-6 py-3 text-sm font-medium text-[#fbf7ef] hover:bg-stone-800 transition-colors"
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
            <div className="rounded-2xl bg-[#fbf7ef] p-6 border border-stone-200 shadow-[0_18px_50px_rgba(87,72,53,0.08)]">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <p className="text-sm text-amber-800">AI Suggestions</p>
                  <h3 className="mt-3 text-xl font-semibold text-stone-950">Inspiration for your next trip</h3>
                </div>
                <Sparkles className="w-6 h-6 text-amber-800" />
              </div>
              <div className="space-y-4">
                {SUGGESTIONS.map((suggestion, idx) => {
                  const Icon = suggestion.icon;
                  return (
                    <div key={idx} className="rounded-2xl border border-stone-200 bg-white/75 p-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-900">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-stone-950">{suggestion.title}</p>
                          <p className="mt-2 text-sm text-stone-500">{suggestion.description}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-[#fbf7ef] p-6 border border-stone-200 shadow-[0_18px_50px_rgba(87,72,53,0.08)]">
              <div className="flex items-center justify-between mb-5">
                <div>
                  <p className="text-sm text-stone-500">Stats</p>
                  <h3 className="mt-2 text-xl font-semibold text-stone-950">Your trip overview</h3>
                </div>
              </div>
              <div className="grid gap-4">
                <div className="rounded-2xl border border-stone-200 bg-white/75 p-4">
                  <p className="text-sm text-stone-500">Active Trips</p>
                  <p className="mt-2 text-2xl font-semibold text-stone-950">{trips.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length}</p>
                </div>
                <div className="rounded-2xl border border-stone-200 bg-white/75 p-4">
                  <p className="text-sm text-stone-500">Total Budget</p>
                  <p className="mt-2 text-2xl font-semibold text-stone-950">{formatCurrency(totalBudget, userCurrency)}</p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <section className="rounded-2xl bg-[#fbf7ef] border border-stone-200 p-6 sm:p-8 shadow-[0_18px_50px_rgba(87,72,53,0.08)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-sm text-stone-500">Trending Destinations</p>
              <h2 className="mt-3 text-3xl font-semibold text-stone-950">Plan your next destination</h2>
            </div>
            <Link href="/discover" className="text-sm font-medium text-amber-800 hover:text-amber-900">View all</Link>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Amalfi Coast', sub: 'Italy', image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80' },
              { label: 'Santorini', sub: 'Greece', image: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=80' },
              { label: 'Kyoto', sub: 'Japan', image: 'https://images.unsplash.com/photo-1500534314209-a26a0f6df7d5?auto=format&fit=crop&w=900&q=80' },
              { label: 'Paris', sub: 'France', image: 'https://images.unsplash.com/photo-1491553895911-0055eca6402d?auto=format&fit=crop&w=900&q=80' },
              { label: 'Marrakech', sub: 'Morocco', image: 'https://images.unsplash.com/photo-1500534314209-a26a0f6df7d5?auto=format&fit=crop&w=900&q=80' },
            ].map((destination) => (
              <div key={destination.label} className="group overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:-translate-y-1 hover:shadow-lg hover:shadow-stone-900/10">
                <div className="relative h-48 overflow-hidden">
                  <img src={destination.image} alt={destination.label} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 to-transparent" />
                  <div className="absolute bottom-4 left-4 text-white">
                    <p className="text-sm text-neutral-200">{destination.sub}</p>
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
