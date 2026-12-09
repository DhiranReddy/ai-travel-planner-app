'use client';

import { useEffect, useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Bell, Compass, ChevronDown, Map as MapIcon, DollarSign, Cloud, Plus, Share2, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { tripService } from '@/lib/trip-service';
import { itineraryService } from '@/lib/itinerary-service';
import { participantService } from '@/lib/participant-service';
import { logger } from '@/lib/logger';

interface Activity {
  id?: string;
  time: string;
  title: string;
  description: string;
  emoji: string;
  price?: number;
}

interface DayDetail {
  day: number;
  date: string;
  activities: Activity[];
  totalDistance?: number;
  totalCost?: number;
  weather?: string;
}

export default function EnhancedItineraryPage() {
  const params = useParams();
  const tripId = params?.id as string;
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [mapOpen, setMapOpen] = useState(false);

  useEffect(() => {
    logger.componentMount('EnhancedItineraryPage', { tripId });
    return () => logger.componentUnmount('EnhancedItineraryPage');
  }, [tripId]);

  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const { data: itineraries } = useQuery({
    queryKey: ['itineraries', tripId],
    queryFn: () => itineraryService.getTripItineraries(tripId),
    enabled: !!tripId,
  });

  const { data: participants } = useQuery({
    queryKey: ['participants', tripId],
    queryFn: () => participantService.getTripParticipants(tripId),
    enabled: !!tripId,
  });

  // Use the trip start date when available; a fixed fallback keeps sample content stable.
  const itineraryStartDate = trip?.start_date || '2026-01-01';

  // Sample day data with actual activity structure
  const dayDetails: DayDetail[] = useMemo(
    () => [
      {
        day: 1,
        date: new Date(itineraryStartDate).toLocaleDateString(),
        activities: [
          { time: '08:00', title: 'Arrive at the Airport', emoji: '✈️', description: 'Welcome to your adventure! Pick up rental car', price: 0 },
          { time: '10:30', title: 'Check-in at Hotel', emoji: '🏨', description: 'Settle in and refresh before exploring', price: 340 },
          { time: '13:00', title: 'Lunch at Local Bistro', emoji: '🍽️', description: 'Try authentic local cuisine', price: 52 },
          { time: '15:00', title: 'City Walking Tour', emoji: '🚶', description: 'Guided tour of historic old town', price: 65 },
          { time: '18:30', title: 'Sunset at Viewpoint', emoji: '🌅', description: 'Perfect spot for sunset photos', price: 0 },
          { time: '20:00', title: 'Dinner at Fine Restaurant', emoji: '🍷', description: 'Upscale dining experience', price: 125 },
        ],
        totalDistance: 45,
        totalCost: 582,
        weather: '☀️ 24°C Sunny',
      },
      {
        day: 2,
        date: new Date(new Date(itineraryStartDate).getTime() + 86400000).toLocaleDateString(),
        activities: [
          { time: '07:00', title: 'Sunrise Hike', emoji: '🥾', description: 'Early morning mountain trek with stunning views', price: 0 },
          { time: '12:00', title: 'Picnic Lunch', emoji: '🧺', description: 'Mountain-top picnic with local delicacies', price: 45 },
          { time: '14:30', title: 'Wine Tasting', emoji: '🍷', description: 'Visit local vineyard with sommelier guide', price: 85 },
          { time: '17:00', title: 'Spa Relaxation', emoji: '💆', description: 'Rejuvenate with local spa treatments', price: 120 },
          { time: '19:30', title: 'Dinner & Entertainment', emoji: '🎭', description: 'Traditional music and dance performance', price: 95 },
        ],
        totalDistance: 28,
        totalCost: 345,
        weather: '🌤️ 22°C Partly Cloudy',
      },
      {
        day: 3,
        date: new Date(new Date(itineraryStartDate).getTime() + 172800000).toLocaleDateString(),
        activities: [
          { time: '09:00', title: 'Beach Day', emoji: '🏖️', description: 'Relax on pristine sandy beaches', price: 0 },
          { time: '12:00', title: 'Seafood BBQ', emoji: '🦞', description: 'Fresh catch grilled by local chef', price: 65 },
          { time: '15:00', title: 'Snorkeling Adventure', emoji: '🤿', description: 'Explore coral reefs and marine life', price: 75 },
          { time: '18:00', title: 'Beach Sunset Yoga', emoji: '🧘', description: 'Peaceful yoga session on the beach', price: 0 },
          { time: '20:00', title: 'Night Market Exploration', emoji: '🏮', description: 'Experience local food and crafts', price: 0 },
        ],
        totalDistance: 8,
        totalCost: 140,
        weather: '☀️ 26°C Sunny',
      },
    ],
    [itineraryStartDate]
  );

  const selectedDayData = dayDetails[selectedDay - 1];
  const tripDuration = dayDetails.length;

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-neutral-900">
      {/* Navigation */}
      <nav className="bg-white/95 backdrop-blur border-b border-neutral-100 flex px-8 justify-between items-center h-16 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-700 flex justify-center items-center">
            <Compass className="w-5 h-5" />
          </div>
          <span className="font-semibold text-lg">WandrAI</span>
        </div>
        <div className="flex items-center gap-6">
          <Button variant="outline" size="sm" className="text-neutral-900 border-neutral-200 hover:bg-white">
            <Share2 className="w-4 h-4 mr-2" />
            Share
          </Button>
          <Button variant="outline" size="sm" className="text-neutral-900 border-neutral-200 hover:bg-white">
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>
          <Bell className="w-5 h-5 text-neutral-900/70 cursor-pointer" />
        </div>
      </nav>

      <div className="flex flex-1">
        {/* Left Sidebar - Trip Info & Day Selector */}
        <div className="w-80 bg-white border-r border-neutral-100 p-6 space-y-6 overflow-y-auto max-h-[calc(100vh-64px)]">
          {/* Trip Header */}
          <div className="space-y-1">
            <h1 className="font-serif font-semibold text-neutral-900 text-2xl">{trip?.destination || 'Your Trip'}</h1>
            <p className="text-neutral-500 text-sm">
              {new Date(trip?.start_date || '').toLocaleDateString()} – {new Date(trip?.end_date || '').toLocaleDateString()}
            </p>
            <div className="flex items-center gap-2 mt-2 text-neutral-500 text-xs">
              <span>👥 {participants?.length ?? 2} travelers</span>
              <span>•</span>
              <span>💰 ${trip?.budget || 5572}</span>
            </div>
          </div>

          <div className="bg-white/50 h-px" />

          {/* Day Selector */}
          <div className="space-y-3">
            <span className="text-neutral-500 font-medium text-xs uppercase tracking-wide">Select Day</span>
            <div className="space-y-2">
              {dayDetails.map(day => (
                <button
                  key={day.day}
                  onClick={() => setSelectedDay(day.day)}
                  className={`w-full rounded-lg p-3 text-left transition-all ${
                    selectedDay === day.day
                      ? 'bg-amber-700/30 border border-amber-700/50'
                      : 'bg-white/50 border border-neutral-200 hover:border-neutral-600'
                  }`}
                >
                  <div className="font-semibold text-neutral-900 text-sm">Day {day.day}</div>
                  <div className="text-neutral-500 text-xs">{day.date}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white/50 h-px" />

          {/* Quick Stats */}
          <div className="space-y-3">
            <span className="text-neutral-500 font-medium text-xs uppercase tracking-wide">Trip Overview</span>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-neutral-500">Duration</span>
                <span className="font-medium text-neutral-900">{tripDuration} days</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Total Cost</span>
                <span className="font-medium text-neutral-900">${dayDetails.reduce((sum, d) => sum + (d.totalCost || 0), 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Total Distance</span>
                <span className="font-medium text-neutral-900">{dayDetails.reduce((sum, d) => sum + (d.totalDistance || 0), 0)}km</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center - Timeline View */}
        <div className="flex-1 p-8 space-y-6 overflow-y-auto">
          {selectedDayData && (
            <>
              {/* Day Header */}
              <div className="space-y-2">
                <h2 className="font-serif text-neutral-900 text-4xl font-semibold">Day {selectedDayData.day}</h2>
                <p className="text-neutral-500 text-base">{selectedDayData.date}</p>
              </div>

              {/* Timeline */}
              <div className="space-y-4">
                {selectedDayData.activities.map((activity, index) => (
                  <div key={index} className="flex gap-4 relative">
                    {/* Timeline dot and line */}
                    <div className="flex flex-col items-center pt-1">
                      <div className="w-5 h-5 rounded-full bg-amber-700 ring-4 ring-neutral-900 z-10 relative" />
                      {index < selectedDayData.activities.length - 1 && (
                        <div className="w-1 bg-gradient-to-b from-amber-700 to-transparent flex-1 my-2" />
                      )}
                    </div>

                    {/* Activity Card */}
                    <div className="flex-1 bg-white border border-neutral-100 rounded-xl p-4 hover:border-neutral-200 transition-all">
                      <div className="flex justify-between items-start gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-2xl">{activity.emoji}</span>
                            <div>
                              <p className="font-semibold text-neutral-900 text-sm">{activity.title}</p>
                              <p className="text-neutral-500 text-xs">{activity.time}</p>
                            </div>
                          </div>
                          <p className="text-neutral-500 text-sm ml-8">{activity.description}</p>
                        </div>
                        {activity.price && activity.price > 0 && (
                          <div className="text-right">
                            <div className="font-semibold text-amber-400 text-sm">${activity.price}</div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add Activity Button */}
              <Button className="w-full h-11 bg-amber-700 hover:bg-amber-800 text-neutral-900 rounded-xl font-medium flex items-center justify-center gap-2">
                <Plus className="w-4 h-4" />
                Add Activity
              </Button>
            </>
          )}
        </div>

        {/* Right Sidebar - Map & Summary */}
        <div className="w-80 bg-white border-l border-neutral-100 p-6 space-y-6 overflow-y-auto max-h-[calc(100vh-64px)]">
          {/* Map Placeholder */}
          <div className="space-y-3">
            <span className="text-neutral-500 font-medium text-xs uppercase tracking-wide">Day Map</span>
            <div className="relative w-full h-48 rounded-xl bg-white/50 border border-neutral-200 flex items-center justify-center cursor-pointer hover:border-neutral-600 transition-all">
              <MapIcon className="w-8 h-8 text-neutral-600" />
            </div>
          </div>

          <div className="bg-white/50 h-px" />

          {/* Day Summary */}
          {selectedDayData && (
            <div className="space-y-4">
              <span className="text-neutral-500 font-medium text-xs uppercase tracking-wide">Day Summary</span>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-neutral-500 text-sm">
                    <Cloud className="w-4 h-4" />
                    <span>Weather</span>
                  </div>
                  <span className="text-neutral-900 font-medium">{selectedDayData.weather}</span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-neutral-500 text-sm">
                    <MapIcon className="w-4 h-4" />
                    <span>Distance</span>
                  </div>
                  <span className="text-neutral-900 font-medium">{selectedDayData.totalDistance}km</span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-neutral-500 text-sm">
                    <DollarSign className="w-4 h-4" />
                    <span>Est. Cost</span>
                  </div>
                  <span className="text-neutral-900 font-medium">${selectedDayData.totalCost}</span>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-neutral-500 text-sm">
                    <span>⏱️</span>
                    <span>Duration</span>
                  </div>
                  <span className="text-neutral-900 font-medium">{Math.ceil((selectedDayData.activities.length * 1.5))}h</span>
                </div>
              </div>

              <div className="bg-white/50 h-px" />

              {/* Recommended Add-ons */}
              <div className="space-y-3">
                <span className="text-neutral-500 font-medium text-xs uppercase tracking-wide">Recommended Add-ons</span>
                <div className="space-y-2 text-sm">
                  <div className="rounded-lg bg-white/50 border border-neutral-200 p-2.5">
                    <p className="text-neutral-900 font-medium text-xs">🎭 Evening Show Tickets</p>
                    <p className="text-neutral-500 text-xs mt-0.5">+$45</p>
                  </div>
                  <div className="rounded-lg bg-white/50 border border-neutral-200 p-2.5">
                    <p className="text-neutral-900 font-medium text-xs">🚁 Helicopter Tour</p>
                    <p className="text-neutral-500 text-xs mt-0.5">+$320</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
