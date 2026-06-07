'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { tripService, Trip } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { formatCurrency } from '@/lib/currency';
import { logger } from '@/lib/logger';
import {
  Bell,
  Compass,
  Plus,
  ArrowRight,
  Sparkles,
  MapPin,
  Calendar,
  TrendingUp,
  DollarSign,
  Search,
  Zap,
  MessageSquare,
  LucideIcon,
} from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { toast } from 'sonner';

const SUGGESTIONS = [
  {
    icon: Zap,
    title: '✨ AI Recommends',
    subtitle: 'Paris in Spring',
    description: 'Based on your preferences, this destination would be perfect for you.',
  },
  {
    icon: MessageSquare,
    title: '💬 Chat Tip',
    subtitle: 'Group Voting',
    description: 'Use group voting to decide on activities with your travel group.',
  },
  {
    icon: Calendar,
    title: '📅 Planning Tip',
    subtitle: 'Buffer Days',
    description: 'Add buffer days to your itinerary for spontaneous discoveries.',
  },
];

export default function EnhancedDashboardPage() {
  const [greeting, setGreeting] = useState('');
  const [userName, setUserName] = useState('');
  const [userCurrency, setUserCurrency] = useState('USD');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    logger.componentMount('EnhancedDashboardPage');
    const user = authService.getStoredUser();
    if (user) {
      setUserName(user.name);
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

    return () => logger.componentUnmount('EnhancedDashboardPage');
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
        component: 'EnhancedDashboardPage',
        query: searchQuery,
      });
      toast.success(`Searching for "${searchQuery}"...`);
    }
  };

  const totalBudget = trips.reduce((sum, trip) => sum + (trip.budget || 0), 0);

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      {/* Navigation */}
      <nav className="bg-white border-b border-neutral-200 flex px-8 justify-between items-center h-16 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-700 flex justify-center items-center">
            <Compass className="w-5 h-5 text-white" />
          </div>
          <span className="font-semibold text-lg">Surfr<span className="text-amber-700">AI</span></span>
        </div>
        <div className="flex items-center gap-4">
          <Bell className="w-5 h-5 text-neutral-700 cursor-pointer hover:text-neutral-900" />
          <img
            src="https://images.unsplash.com/photo-1740252117070-7aa2955b25f8?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=100&q=80"
            alt="User"
            className="w-9 h-9 rounded-full ring-2 ring-amber-700 object-cover"
          />
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-8 py-10 space-y-10">
        {/* Hero Section */}
        <div className="relative rounded-3xl overflow-hidden h-80 bg-neutral-900">
          <img
            src="https://images.unsplash.com/photo-1488646953014-85cb44e25828?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=1600&q=80"
            alt="Exotic destination"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/50 to-transparent" />

          <div className="absolute inset-0 flex flex-col justify-between p-8">
            <div>
              <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm border border-white/30 rounded-full px-3.5 py-2 mb-6">
                <Sparkles className="w-4 h-4 text-white" />
                <span className="text-white font-medium text-sm">AI Trip Planner</span>
              </div>
              <h1 className="font-serif text-white text-5xl font-semibold leading-tight max-w-xl">
                Your world, intelligently planned.
              </h1>
            </div>

            {/* Search Box */}
            <div className="flex gap-3 max-w-md">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-neutral-500" />
                <Input
                  placeholder="Ask me anything…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  className="pl-12 h-12 rounded-xl bg-white/90 backdrop-blur border-0 text-neutral-900 placeholder-neutral-600"
                />
              </div>
              <Button
                onClick={handleSearch}
                className="h-12 bg-amber-700 hover:bg-amber-800 text-white rounded-xl px-6 font-semibold"
              >
                Search
              </Button>
            </div>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Upcoming Trips */}
          <div className="lg:col-span-2 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-neutral-900 text-2xl">Your Upcoming Trips</h2>
              <Link
                href="/trips"
                className="text-sm text-amber-700 hover:text-amber-800 font-medium flex items-center gap-1 group"
              >
                View All
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
            </div>

            {isLoading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-200 border-t-amber-700" />
              </div>
            ) : upcomingTrips.length > 0 ? (
              <div className="space-y-4">
                {upcomingTrips.slice(0, 4).map((trip) => {
                  const tripDuration = Math.ceil(
                    (new Date(trip.end_date).getTime() - new Date(trip.start_date).getTime()) / (1000 * 60 * 60 * 24)
                  );
                  const daysUntilStart = Math.ceil(
                    (new Date(trip.start_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
                  );
                  const progressPercent = Math.min(100, Math.max(0, ((tripDuration - daysUntilStart) / tripDuration) * 100));

                  return (
                    <Link
                      key={trip.id}
                      href={`/trips/${trip.id}`}
                      className="group block bg-white border border-neutral-200 rounded-2xl p-6 hover:border-amber-700 hover:shadow-lg transition-all"
                    >
                      <div className="flex items-start justify-between mb-4">
                        <div>
                          <h3 className="font-semibold text-neutral-900 text-lg mb-1">{trip.name}</h3>
                          <div className="flex items-center gap-2 text-neutral-600 text-sm">
                            <MapPin className="w-4 h-4" />
                            {trip.destinations?.[0] || trip.destination || 'Unknown'}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold text-amber-700 text-lg">{daysUntilStart}d</div>
                          <div className="text-xs text-neutral-600">to go</div>
                        </div>
                      </div>

                      <div className="space-y-2 mb-4">
                        <div className="flex items-center justify-between text-xs text-neutral-600">
                          <span>Progress</span>
                          <span>{Math.round(progressPercent)}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-neutral-200 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-amber-600 to-amber-500 transition-all duration-500"
                            style={{ width: `${progressPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-4">
                          <span className="text-neutral-600">
                            {format(new Date(trip.start_date), 'MMM d')} – {format(new Date(trip.end_date), 'MMM d, yyyy')}
                          </span>
                        </div>
                        <span className="px-3 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
                          {trip.status === 'confirmed'
                            ? 'Confirmed'
                            : trip.status === 'collecting_responses'
                              ? 'Planning'
                              : trip.status === 'generating_itinerary'
                                ? 'Generating'
                                : 'Draft'}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <Card className="border border-neutral-200 bg-neutral-50 rounded-2xl">
                <CardContent className="pt-12 pb-12 text-center">
                  <div className="w-16 h-16 bg-neutral-200 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Calendar className="w-8 h-8 text-neutral-600" />
                  </div>
                  <h3 className="text-lg font-semibold text-neutral-900 mb-2">No upcoming trips</h3>
                  <p className="text-neutral-600 mb-6">Start planning your next adventure today!</p>
                  <Link
                    href="/trips/new"
                    className="inline-flex items-center gap-2 bg-amber-700 text-white px-6 py-3 rounded-full text-sm font-medium hover:bg-amber-800 transition-colors"
                  >
                    Create Trip
                    <Plus className="w-4 h-4" />
                  </Link>
                </CardContent>
              </Card>
            )}

            {/* Stats */}
            <div className="grid grid-cols-2 gap-4">
              <Card className="border border-neutral-200 rounded-2xl">
                <CardContent className="p-6">
                  <div className="flex items-center gap-2 mb-3">
                    <TrendingUp className="w-4 h-4 text-amber-700" />
                    <span className="text-xs text-neutral-600 uppercase tracking-wide font-medium">Active Trips</span>
                  </div>
                  <p className="text-3xl font-semibold text-neutral-900">
                    {trips.filter((t) => t.status !== 'completed' && t.status !== 'cancelled').length}
                  </p>
                </CardContent>
              </Card>
              <Card className="border border-neutral-200 rounded-2xl">
                <CardContent className="p-6">
                  <div className="flex items-center gap-2 mb-3">
                    <DollarSign className="w-4 h-4 text-amber-700" />
                    <span className="text-xs text-neutral-600 uppercase tracking-wide font-medium">Total Budget</span>
                  </div>
                  <p className="text-3xl font-semibold text-neutral-900">{formatCurrency(totalBudget, userCurrency)}</p>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Right Column - AI Suggestions */}
          <div className="space-y-6">
            <h2 className="font-semibold text-neutral-900 text-xl">AI Suggestions</h2>

            <div className="space-y-4">
              {SUGGESTIONS.map((suggestion, idx) => {
                const Icon = suggestion.icon;
                return (
                  <Card
                    key={idx}
                    className="border border-amber-200 bg-amber-50/50 rounded-2xl hover:shadow-md transition-all cursor-pointer"
                  >
                    <CardContent className="p-5">
                      <div className="flex items-start gap-3 mb-3">
                        <div className="w-10 h-10 rounded-lg bg-amber-700/10 flex items-center justify-center flex-shrink-0">
                          <Icon className="w-5 h-5 text-amber-700" />
                        </div>
                        <div className="flex-1">
                          <p className="font-semibold text-neutral-900 text-sm leading-5">{suggestion.title}</p>
                        </div>
                      </div>
                      <p className="text-neutral-700 text-sm leading-5">{suggestion.description}</p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Quick Actions Card */}
            <Card className="border border-neutral-200 bg-gradient-to-br from-amber-700 to-amber-800 rounded-2xl">
              <CardContent className="p-6">
                <h3 className="font-semibold text-white mb-4 text-base">Quick Actions</h3>
                <div className="space-y-3">
                  <Link
                    href="/trips/new"
                    className="flex items-center gap-3 w-full p-3 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-white text-sm font-medium"
                  >
                    <Plus className="w-4 h-4" />
                    Create Trip
                  </Link>
                  <Link
                    href="/trips"
                    className="flex items-center gap-3 w-full p-3 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-white text-sm font-medium"
                  >
                    <Calendar className="w-4 h-4" />
                    View All Trips
                  </Link>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
