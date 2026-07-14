'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { Sparkles, Search, ChevronRight, Send, Plus, Compass } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import DynamicImage from '@/components/DynamicImage';

interface MockTrip {
  id: string;
  name: string;
  destination: string;
  start_date: string;
  end_date: string;
  progress: number;
  image: string;
}



const AI_SUGGESTIONS = [
  {
    title: 'Ubud, Bali',
    image: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=150&q=80',
    description: 'Matches your love for nature retreats and wellness escapes.',
  },
  {
    title: 'Marrakech',
    image: 'https://images.unsplash.com/photo-1539650116574-8efeb43e2750?auto=format&fit=crop&w=150&q=80',
    description: 'Rich culture & vibrant markets, perfect for your spring window.',
  },
  {
    title: 'Lisbon',
    image: 'https://images.unsplash.com/photo-1509840144524-f6790bc57f4b?auto=format&fit=crop&w=150&q=80',
    description: 'Coastal charm on a budget — pairs well with your style.',
  },
];

const TRENDING_DESTINATIONS = [
  { label: 'Amalfi Coast', sub: 'Italy', image: 'https://images.unsplash.com/photo-1486894980609-fcfec3f2430e?auto=format&fit=crop&w=300&q=80' },
  { label: 'Santorini', sub: 'Greece', image: 'https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=300&q=80' },
  { label: 'Kyoto', sub: 'Japan', image: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=300&q=80' },
  { label: 'Paris', sub: 'France', image: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=300&q=80' },
  { label: 'Marrakech', sub: 'Morocco', image: 'https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=300&q=80' },
];

export default function DashboardPage() {
  const router = useRouter();
  const [userName, setUserName] = useState('Sofia');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    logger.componentMount('DashboardPage');
    const user = authService.getStoredUser();
    if (user && user.name) {
      setUserName(user.name.split(' ')[0]);
    }
    return () => logger.componentUnmount('DashboardPage');
  }, []);

  const { data: dbTrips = [], isLoading } = useQuery({
    queryKey: ['trips'],
    queryFn: () => tripService.getTrips(),
  });

  const handleSearch = () => {
    if (searchQuery.trim()) {
      logger.userAction('Dashboard search', 'Search input', {
        component: 'DashboardPage',
        query: searchQuery,
      });
      router.push(`/trips/new?prompt=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  // Calculate trip progress based on actual status
  const getTripProgress = (status: string) => {
    const progressMap: Record<string, number> = {
      draft: 15,
      planning: 25,
      collecting_responses: 50,
      generating_itinerary: 75,
      confirmed: 90,
      completed: 100,
    };
    return progressMap[status] ?? 20;
  };

  // Process database trips for display
  const activeDbTrips = dbTrips.filter(t => t.status !== 'cancelled').map(t => ({
    id: t.id,
    name: t.name,
    destination: t.destinations?.[0] || t.destination || 'Destination',
    start_date: t.start_date,
    end_date: t.end_date,
    progress: getTripProgress(t.status),
    image: t.image_url || 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80',
  }));

  return (
    <div className="space-y-10 text-neutral-900 pb-12">
      
      {/* 1. Hero Section Banner */}
      <div className="relative rounded-3xl overflow-hidden min-h-[22rem] bg-neutral-900 shadow-md">
        <img
          src="https://images.unsplash.com/photo-1488646953014-85cb44e25828?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&w=1600&q=80"
          alt="Coastal cliffs landscape"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/35 to-transparent" />
        
        {/* Banner Content */}
        <div className="absolute inset-0 flex flex-col justify-between p-8 sm:p-10">
          <div>
            <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-md border border-white/25 rounded-full px-4 py-1.5 text-white text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              AI Trip Planner
            </div>
            <h1 className="text-4xl sm:text-5xl font-serif font-semibold text-white leading-tight mt-6">
              Where to next, {userName}?
            </h1>
          </div>

          {/* Interactive AI Planner Input Box */}
          <div className="relative flex items-center max-w-2xl bg-white rounded-full shadow-lg p-1.5 border border-neutral-100">
            <div className="flex-1 flex items-center pl-4">
              <Search className="w-5 h-5 text-neutral-400 flex-shrink-0" />
              <input
                type="text"
                placeholder="Ask me anything... Paris in spring, budget honeymoon, 7-day Japan..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                className="w-full bg-transparent border-0 outline-none text-sm text-neutral-900 placeholder-neutral-400 px-3 py-2.5"
              />
            </div>
            
            <button
              onClick={handleSearch}
              className="flex items-center gap-2 rounded-full bg-[#C05C38] text-white px-6 py-3 text-sm font-semibold hover:bg-[#A84A28] shadow-md transition flex-shrink-0"
            >
              <Send className="w-4 h-4" />
              Plan Trip
            </button>
          </div>
        </div>
      </div>

      {/* 2. Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column - Upcoming Trips (2 spans) */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-neutral-950 text-2xl">Your Upcoming Trips</h2>
            <Link
              href="/trips/new"
              className="text-[#C05C38] hover:text-[#A84A28] text-sm font-medium flex items-center gap-1 transition"
            >
              <Plus className="w-4 h-4" />
              Create Trip
            </Link>
          </div>

          {/* Trips Cards List */}
          <div className="space-y-4">
            {activeDbTrips.length === 0 ? (
              <div className="bg-white rounded-2xl border border-neutral-100 p-10 text-center shadow-[0_4px_20px_rgba(87,72,53,0.02)]">
                <div className="w-16 h-16 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Compass className="w-8 h-8 text-neutral-300" />
                </div>
                <h3 className="text-lg font-bold text-neutral-900 mb-2">No trips yet</h3>
                <p className="text-neutral-500 text-sm mb-6 max-w-sm mx-auto">
                  You haven&apos;t planned any trips. Get started by creating your first adventure!
                </p>
                <Link
                  href="/trips/new"
                  className="inline-flex items-center gap-2 bg-[#C05C38] text-white px-6 py-3 rounded-full text-sm font-semibold hover:bg-[#A84A28] shadow-md transition"
                >
                  <Plus className="w-4 h-4" />
                  Create Your First Trip
                </Link>
              </div>
            ) : (
              activeDbTrips.map((trip, idx) => {
                const start = new Date(trip.start_date);
                const end = new Date(trip.end_date);
                const duration = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

                return (
                  <Link
                    key={`${trip.id}-${idx}`}
                    href={`/trips/${trip.id}`}
                    className="flex items-center gap-5 bg-white rounded-2xl border border-neutral-100 hover:border-neutral-200 p-4 shadow-[0_4px_20px_rgba(87,72,53,0.02)] hover:shadow-lg transition duration-200 group"
                  >
                    {/* Thumbnail Image on the Left */}
                    <div className="w-28 h-28 rounded-xl overflow-hidden flex-shrink-0 bg-neutral-100 relative">
                      <div className="absolute inset-0 transition duration-300 group-hover:scale-105">
                        <DynamicImage
                          title={trip.destination}
                          destination={trip.destination}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>

                    {/* Trip Details on the Right */}
                    <div className="flex-1 min-w-0 pr-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-neutral-400 text-xs font-semibold">
                          {format(start, 'MMM d')} – {format(end, 'MMM d, yyyy')} • {duration} days
                        </span>
                        <span className="text-neutral-400 text-[10px] font-bold uppercase bg-neutral-100 px-2 py-0.5 rounded-md">
                          {trip.progress}% ready
                        </span>
                      </div>
                      
                      <h3 className="text-lg font-bold text-neutral-950 mt-1 truncate">
                        {trip.name}
                      </h3>
                      
                      {/* View Itinerary Link */}
                      <div className="mt-4 flex items-center justify-between">
                        <span className="text-[#C05C38] text-sm font-semibold hover:underline flex items-center gap-1">
                          View Itinerary
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                        
                        {/* Simple progress bar */}
                        <div className="w-28 h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                          <div
                            className="h-full bg-[#C05C38] rounded-full"
                            style={{ width: `${trip.progress}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column - AI Suggestions */}
        <div className="space-y-6">
          <h2 className="font-semibold text-neutral-950 text-xl">AI Suggestions For You</h2>

          <div className="space-y-4">
            {AI_SUGGESTIONS.map((suggestion, idx) => (
              <Link
                href={`/trips/new?destination=${encodeURIComponent(suggestion.title)}`}
                key={idx}
                className="flex gap-4 bg-white rounded-2xl border border-neutral-100 p-4 shadow-[0_4px_20px_rgba(87,72,53,0.02)] hover:border-neutral-200 transition group"
              >
                {/* Square suggestion image on left */}
                <div className="w-16 h-16 rounded-xl overflow-hidden flex-shrink-0 bg-neutral-100">
                  <img
                    src={suggestion.image}
                    alt={suggestion.title}
                    className="w-full h-full object-cover transition duration-300 group-hover:scale-110"
                  />
                </div>

                {/* Info and badge on right */}
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-neutral-950 text-sm">{suggestion.title}</h4>
                    <span className="text-[10px] font-bold text-[#C05C38] bg-[#C05C38]/10 px-2 py-0.5 rounded-full uppercase">
                      Explore
                    </span>
                  </div>
                  <p className="text-neutral-500 text-xs mt-1 leading-normal">
                    {suggestion.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Trending Destinations Grid */}
      <section className="space-y-6 pt-6">
        <h2 className="font-semibold text-neutral-950 text-2xl">Trending Destinations</h2>
        
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {TRENDING_DESTINATIONS.map((dest, idx) => (
            <Link
              href={`/trips/new?destination=${encodeURIComponent(dest.label)}`}
              key={idx}
              className="group relative overflow-hidden rounded-2xl aspect-[3/4] bg-neutral-900 shadow-sm cursor-pointer"
            >
              <img
                src={dest.image}
                alt={dest.label}
                className="absolute inset-0 w-full h-full object-cover transition duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
              
              <div className="absolute bottom-4 left-4 text-white">
                <span className="text-[10px] text-white/70 font-semibold tracking-wider block">
                  {dest.sub}
                </span>
                <h3 className="text-base font-bold leading-tight mt-0.5 group-hover:text-[#C05C38] transition-colors">
                  {dest.label}
                </h3>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
