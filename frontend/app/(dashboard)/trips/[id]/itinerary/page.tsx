'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { tripService } from '@/lib/trip-service';
import { itineraryService } from '@/lib/itinerary-service';
import { participantService } from '@/lib/participant-service';
import { mapsService } from '@/lib/maps-service';
import { questionnaireService } from '@/lib/questionnaire-service';
import DynamicImage from '@/components/DynamicImage';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import {
  Compass, Sparkles, MapPin, Users, DollarSign, Calendar, Edit3, Eye,
  Share2, FileText, Download, Star, Map, Cloud, Landmark, Utensils,
  Plus, Edit, Trash2, Send, Wand2, ChevronRight, CheckCircle2, Loader2, ArrowLeft
} from 'lucide-react';
import { format } from 'date-fns';
import Image from 'next/image';

const TripLocationsMap = dynamic(() => import('@/components/TripLocationsMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[220px] rounded-2xl border border-neutral-200 bg-white flex items-center justify-center text-neutral-500 text-sm">
      <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading map...
    </div>
  ),
});

// Mock Data for Kyoto Demo Trip to match Screenshots exactly
const MOCK_ITINERARY_DAYS = [
  {
    day: 1,
    title: 'Arrival & Gion District',
    date: 'Apr 12',
    activities: [
      {
        time: '14:00',
        category: 'Culture',
        title: 'Check-in at Hoshinoya Ryokan',
        description: 'Settle into a riverside luxury ryokan with private onsen and tatami suites overlooking the Kamo River.',
        image: 'https://images.unsplash.com/photo-1590523277543-a94d2e4eb00b?auto=format&fit=crop&w=400&q=80',
      },
      {
        time: '17:00',
        category: 'Sightseeing',
        title: 'Evening Stroll through Gion',
        description: "Wander the lantern-lit lanes of Kyoto's historic geisha district, catching glimpses of maiko en route to evening engagements.",
        image: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=400&q=80',
      },
      {
        time: '19:30',
        category: 'Food',
        title: 'Kaiseki Dinner at Kikunoi',
        description: 'A three-Michelin-star multi-course seasonal tasting menu celebrating the art of Kyoto cuisine.',
        image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=400&q=80',
      },
    ],
  },
  {
    day: 2,
    title: 'Arashiyama & Temples',
    date: 'Apr 13',
    activities: [
      {
        time: '08:30',
        category: 'Nature',
        title: 'Bamboo Grove Walk',
        description: 'Arrive early to wander the towering Sagano bamboo paths before the crowds — golden morning light filters beautifully through the stalks.',
        image: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=400&q=80',
      },
      {
        time: '11:00',
        category: 'Temple',
        title: 'Tenryu-ji Temple & Garden',
        description: 'A UNESCO Zen temple with a 14th-century landscape garden. Allow time to sit by the Sogen pond and admire the borrowed mountain scenery.',
        image: 'https://images.unsplash.com/photo-1601042879364-f3947d3f9c16?auto=format&fit=crop&w=400&q=80',
      },
      {
        time: '13:30',
        category: 'Food',
        title: 'Lunch at Arashiyama Yoshimura',
        description: 'Handmade soba noodles with sweeping views over the Togetsukyo Bridge and Katsura River. Book a window table for the best vista.',
        image: 'https://images.unsplash.com/photo-1569058242253-92a9c755a0ec?auto=format&fit=crop&w=400&q=80',
      },
    ],
  },
  {
    day: 3,
    title: 'Fushimi Inari Shrines',
    date: 'Apr 14',
    activities: [
      {
        time: '09:00',
        category: 'Sightseeing',
        title: 'Fushimi Inari Torii Gates',
        description: 'Hike through thousands of vibrant vermilion torii gates lining the paths up the sacred Mount Inari.',
        image: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=400&q=80',
      },
    ],
  },
  {
    day: 4,
    title: 'Tea Ceremony & Higashiyama',
    date: 'Apr 15',
    activities: [
      {
        time: '10:00',
        category: 'Culture',
        title: 'Private Chado Tea Ceremony',
        description: 'Experience the traditional ritual preparation and presentation of powdered green tea (matcha).',
        image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=400&q=80',
      },
    ],
  },
  {
    day: 5,
    title: 'Markets & Departure',
    date: 'Apr 16',
    activities: [
      {
        time: '10:00',
        category: 'Shopping',
        title: 'Nishiki Market Exploration',
        description: 'Browse the narrow five-block shopping street lined by more than a hundred food stalls and shops.',
        image: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=400&q=80',
      },
    ],
  },
];

/** Fetches live trip locations and renders the real Leaflet map */
function MapWidget({ tripId }: { tripId: string }) {
  const { data: mapData, isLoading } = useQuery({
    queryKey: ['map-locations', tripId],
    queryFn: () => mapsService.getTripLocations(tripId),
    enabled: !!tripId,
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="w-full h-[260px] rounded-2xl border border-neutral-200 bg-white flex items-center justify-center text-neutral-500 text-sm">
        <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading map...
      </div>
    );
  }

  const locations = mapData?.locations ?? [];

  return (
    <div className="w-full h-[260px]">
      <TripLocationsMap locations={locations} />
    </div>
  );
}

export default function TripItineraryPage() {
  const params = useParams();
  const tripId = params?.id as string;
  const queryClient = useQueryClient();

  const [layoutMode, setLayoutMode] = useState<'editorial' | 'builder'>('editorial');
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isSubmittingPrompt, setIsSubmittingPrompt] = useState(false);

  useEffect(() => {
    logger.componentMount('TripItineraryPage', { tripId });
    return () => logger.componentUnmount('TripItineraryPage');
  }, [tripId]);

  // Fetch actual Trip details from the backend database
  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId && !tripId.startsWith('mock'),
  });

  // Fetch actual Itineraries from database
  const { data: itineraries = [], isLoading: isItineraryLoading } = useQuery({
    queryKey: ['itineraries', tripId],
    queryFn: () => itineraryService.getTripItineraries(tripId),
    enabled: !!tripId && !tripId.startsWith('mock'),
  });

  // Fetch actual Participants
  const { data: participants = [] } = useQuery({
    queryKey: ['participants', tripId],
    queryFn: () => participantService.getTripParticipants(tripId),
    enabled: !!tripId && !tripId.startsWith('mock'),
  });

  // Fetch questionnaires for this trip
  const { data: questionnaires = [] } = useQuery({
    queryKey: ['questionnaires', tripId],
    queryFn: () => questionnaireService.getTripQuestionnaires(tripId),
    enabled: !!tripId && !tripId.startsWith('mock'),
  });

  // Mutation to trigger AI Generation
  const generateMutation = useMutation({
    mutationFn: () => itineraryService.generateItinerary(tripId),
    onSuccess: () => {
      toast.success('AI is planning your itinerary! Wait a moment.');
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] }), 6000);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || err.message || 'Generation failed');
    },
  });

  // Only treat as mock when the tripId explicitly starts with 'mock'
  // Real trips with no itinerary yet show the "Generate" empty state
  const isMock = tripId?.startsWith('mock');

  // Dynamic values
  const destination = isMock ? 'Kyoto, Japan' : (trip?.destinations?.[0] || trip?.destination || 'Your Trip');
  const durationText = isMock ? '5 Days' : trip ? `${Math.ceil((new Date(trip.end_date).getTime() - new Date(trip.start_date).getTime()) / (1000 * 60 * 60 * 24)) + 1} Days` : 'Planning';
  const datesText = isMock ? 'Apr 12 — Apr 16, 2026' : trip ? `${format(new Date(trip.start_date), 'MMM d')} — ${format(new Date(trip.end_date), 'MMM d, yyyy')}` : '';
  const travelersCount = isMock ? 2 : (participants.length + 1);
  const stopsCount = isMock ? 14 : 'Custom';
  const activeItinerary = itineraries[0] || null;

  // Process itinerary schedule
  const currentItineraryDays = useMemo(() => {
    if (isMock) return MOCK_ITINERARY_DAYS;
    if (!activeItinerary || !activeItinerary.daily_schedule) return [];

    return activeItinerary.daily_schedule.map((day: any) => {
      const items: any[] = [];
      if (day.activities) {
        day.activities.forEach((act: any) => {
          items.push({
            time: act.time || '10:00',
            category: 'Activity',
            title: act.activity || 'Activity Stop',
            description: act.description || '',
            image: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80',
          });
        });
      }
      if (day.restaurants) {
        day.restaurants.forEach((rest: any) => {
          items.push({
            time: 'Mealtime',
            category: 'Food',
            title: rest.name || 'Restaurant Dining',
            description: `Meal: ${rest.meal || 'Dining'} - Recommended for quality cuisine.`,
            image: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=400&q=80',
          });
        });
      }
      if (day.attractions) {
        day.attractions.forEach((attr: any) => {
          items.push({
            time: attr.best_time || 'Daytime',
            category: 'Sightseeing',
            title: attr.name || 'Tourist Landmark',
            description: attr.description || '',
            image: 'https://images.unsplash.com/photo-1601042879364-f3947d3f9c16?auto=format&fit=crop&w=400&q=80',
          });
        });
      }
      return {
        day: day.day,
        title: day.title || `Day ${day.day}`,
        date: `Day ${day.day}`,
        activities: items.sort((a, b) => a.time.localeCompare(b.time)),
      };
    });
  }, [isMock, activeItinerary]);

  const handleAiAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;

    setIsSubmittingPrompt(true);
    logger.userAction('AI Itinerary adjust requested', 'Chat Input', {
      component: 'TripItineraryPage',
      prompt: aiPrompt,
    });

    try {
      // If mock, simulate updates
      if (isMock) {
        toast.success('AI is adjusting your day based on: ' + aiPrompt);
        setTimeout(() => {
          toast.success('Itinerary adjusted successfully!');
          setIsSubmittingPrompt(false);
          setAiPrompt('');
        }, 1500);
      } else if (activeItinerary) {
        await itineraryService.optimizeItinerary(activeItinerary.id, aiPrompt, 'general');
        toast.success('Itinerary adjustment successfully requested.');
        queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] });
        setIsSubmittingPrompt(false);
        setAiPrompt('');
      }
    } catch (err: any) {
      toast.error(err.message || 'AI adjustment failed');
      setIsSubmittingPrompt(false);
    }
  };

  // Scroll helper for Editorial View day tabs
  const scrollToDaySection = (dayNum: number) => {
    const el = document.getElementById(`editorial-day-${dayNum}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Render "No Itinerary yet" state for real trips with no generated itinerary
  if (!isMock && !isItineraryLoading && itineraries.length === 0) {
    const hasQuestionnaire = questionnaires.length > 0;
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center bg-[#FAF6EE] relative p-4">
        <Link 
          href={`/trips/${tripId}`} 
          className="absolute top-6 left-6 inline-flex items-center gap-2 px-4 py-2 bg-white text-neutral-900 border border-neutral-200 rounded-full text-sm font-medium hover:bg-neutral-50 transition-colors shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Trip
        </Link>

        <div className="max-w-md w-full bg-white rounded-3xl border border-neutral-100 p-8 text-center shadow-[0_10px_40px_rgba(87,72,53,0.03)] mt-12">
          <div className="w-16 h-16 bg-[#C05C38]/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-8 h-8 text-[#C05C38]" />
          </div>
          <h3 className="text-xl font-bold text-neutral-900 mb-2">Create your AI Itinerary</h3>
          <p className="text-neutral-500 text-sm mb-6">
            Let our AI scan your group preferences and craft a fully custom travel schedule for{trip ? ` ${destination}` : ' your trip'}.
          </p>
          {!hasQuestionnaire ? (
            <div className="w-full space-y-3">
              <div className="p-4 bg-amber-50 border border-amber-100 rounded-xl text-left">
                <p className="text-sm text-amber-800 font-medium">Questionnaire Required</p>
                <p className="text-xs text-amber-700/80 mt-1">Please create a questionnaire to gather preferences before generating an itinerary.</p>
              </div>
              <Link
                href={`/trips/${tripId}/questionnaires`}
                className="w-full h-12 bg-white border border-neutral-200 text-neutral-900 hover:bg-neutral-50 rounded-xl font-semibold flex items-center justify-center gap-2 transition"
              >
                Go to Questionnaires
              </Link>
            </div>
          ) : (
            <button
              onClick={() => generateMutation.mutate()}
              disabled={generateMutation.isPending}
              className="w-full h-12 bg-[#C05C38] text-white hover:bg-[#A84A28] rounded-xl font-semibold flex items-center justify-center gap-2 shadow-lg shadow-orange-700/10 transition"
            >
              {generateMutation.isPending
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Planning itinerary...</>
                : <><Sparkles className="w-4 h-4" /> Generate Itinerary with AI</>}
            </button>
          )}
          {trip && hasQuestionnaire && (
            <p className="text-xs text-neutral-400 mt-4">
              AI uses your questionnaire responses and group voting results to build a personalised day-by-day plan.
            </p>
          )}
        </div>
      </div>
    );
  }

  // Still loading
  if (!isMock && isItineraryLoading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center bg-[#FAF6EE]">
        <Loader2 className="w-8 h-8 animate-spin text-[#C05C38]" />
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-[#FAF6EE] font-sans">
      
      {/* ==================== 1. EDITORIAL LAYOUT (IMAGE 3) ==================== */}
      {layoutMode === 'editorial' && (
        <div className="space-y-8 pb-16">
          
          {/* Header Cover Banner */}
          <div className="relative rounded-3xl overflow-hidden min-h-[22rem] bg-white shadow-md">
            <DynamicImage
              title={destination}
              destination={destination}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
            
            <Link 
              href={`/trips/${tripId}`} 
              className="absolute top-6 left-6 p-2 bg-black/30 hover:bg-black/50 backdrop-blur-sm rounded-xl transition-colors z-20"
            >
              <ArrowLeft className="w-5 h-5 text-white" />
            </Link>

            {/* Header Overlays */}
            <div className="absolute inset-0 flex flex-col justify-between p-8">
              <div className="flex gap-2">
                <span className="bg-[#C05C38] text-white font-bold text-[10px] uppercase px-3 py-1 rounded-md tracking-wider">
                  AI Curated
                </span>
                <span className="bg-white/20 backdrop-blur border border-white/20 text-white font-bold text-[10px] uppercase px-3 py-1 rounded-md tracking-wider">
                  Spring 2026
                </span>
              </div>

              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div className="text-white space-y-1">
                  <h1 className="text-4xl md:text-5xl font-serif font-bold tracking-tight drop-shadow-lg">
                    {destination}
                  </h1>
                  <p className="text-white/80 text-lg font-medium drop-shadow">{durationText}</p>
                  
                  <div className="flex flex-wrap items-center gap-3 text-white/70 text-xs font-semibold pt-2">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      {datesText}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      {travelersCount} Travelers
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {stopsCount} Stops
                    </span>
                  </div>
                </div>

                {/* Banner Buttons */}
                <div className="flex flex-wrap gap-2.5">
                  <button className="h-10 px-4 rounded-xl bg-white/10 backdrop-blur border border-white/20 text-white text-xs font-semibold hover:bg-white/20 transition flex items-center gap-2">
                    <Share2 className="w-3.5 h-3.5" />
                    Share
                  </button>
                  <button className="h-10 px-4 rounded-xl bg-white/10 backdrop-blur border border-white/20 text-white text-xs font-semibold hover:bg-white/20 transition flex items-center gap-2">
                    <Download className="w-3.5 h-3.5" />
                    Export PDF
                  </button>
                  <button
                    onClick={() => setLayoutMode('builder')}
                    className="h-10 px-5 rounded-xl bg-[#C05C38] text-white text-xs font-semibold hover:bg-[#A84A28] shadow-md shadow-orange-950/20 transition flex items-center gap-2"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Trip
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky JUMP TO Tabs */}
          <div className="sticky top-16 z-10 bg-[#FAF6EE]/95 backdrop-blur py-3 border-b border-neutral-200/50 flex items-center gap-4">
            <span className="text-neutral-500 font-bold text-xs uppercase tracking-wider">Jump To</span>
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {currentItineraryDays.map((day) => (
                <button
                  key={day.day}
                  onClick={() => scrollToDaySection(day.day)}
                  className={`h-9 px-4 rounded-full text-xs font-semibold transition ${
                    selectedDay === day.day
                      ? 'bg-[#C05C38] text-white shadow-md'
                      : 'bg-white hover:bg-neutral-100 text-neutral-600 border border-neutral-200/40'
                  }`}
                >
                  Day {day.day}
                </button>
              ))}
            </div>
          </div>

          {/* Two-Column Grid Content */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-start">
            
            {/* Left Column: Itinerary Stops (3 spans) */}
            <div className="lg:col-span-3 space-y-10">
              {currentItineraryDays.map((day) => (
                <div
                  key={day.day}
                  id={`editorial-day-${day.day}`}
                  className="space-y-6 scroll-mt-28"
                  onMouseEnter={() => setSelectedDay(day.day)}
                >
                  {/* Day Divider Head */}
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#C05C38] text-white font-bold text-base flex items-center justify-center flex-shrink-0 shadow-md">
                      {day.day}
                    </div>
                    <div>
                      <h2 className="text-xl font-bold text-neutral-900 leading-tight">
                        {day.title}
                      </h2>
                      <p className="text-xs text-neutral-500 font-medium">
                        {day.activities.length} activities • {day.date}
                      </p>
                    </div>
                  </div>

                  {/* Day Activities Timeline */}
                  <div className="pl-5 border-l-2 border-neutral-200/80 ml-5 space-y-8">
                    {day.activities.map((act, index) => (
                      <div key={index} className="relative flex flex-col md:flex-row gap-5 items-start">
                        {/* Timeline dot */}
                        <div className="absolute -left-[27px] top-1.5 w-3.5 h-3.5 rounded-full bg-white border-2 border-[#C05C38]" />
                        
                        {/* Card Details */}
                        <div className="flex-1 space-y-1 pr-4 min-w-0">
                          <div className="flex items-center gap-2.5 text-xs">
                            <span className="font-semibold text-neutral-800">{act.time}</span>
                            <span className="px-2 py-0.5 rounded-md font-bold uppercase text-[9px] bg-[#C05C38]/10 text-[#C05C38]">
                              {act.category}
                            </span>
                          </div>
                          
                          <h3 className="font-bold text-neutral-900 text-lg">
                            {act.title}
                          </h3>
                          
                          <p className="text-neutral-500 text-sm leading-relaxed pr-2">
                            {act.description}
                          </p>

                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(act.title + ' ' + destination)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#C05C38] text-xs font-semibold hover:underline pt-2"
                          >
                            <MapPin className="w-3 h-3" />
                            View on map
                          </a>
                        </div>

                        {/* Card Image */}
                        <div className="w-32 h-20 rounded-xl overflow-hidden bg-neutral-100 flex-shrink-0">
                          {isMock ? (
                            <Image
                              src={act.image}
                              alt={act.title}
                              width={256}
                              height={160}
                              unoptimized
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <DynamicImage
                              title={act.title}
                              destination={destination}
                              className="w-full h-full"
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Right Column: Sticky Maps & Widgets (2 spans) */}
            <div className="lg:col-span-2 space-y-6 sticky top-28">
              
              {/* Live Map */}
              {isMock ? (
                <div className="rounded-2xl overflow-hidden bg-neutral-100 border border-neutral-200/50 shadow-sm aspect-video relative">
                  <Image
                    src="https://images.unsplash.com/photo-1524661135-423995f22d0b?auto=format&fit=crop&w=600&q=80"
                    alt="Trip map pins"
                    width={1200}
                    height={675}
                    unoptimized
                    loading="lazy"
                    className="w-full h-full object-cover opacity-80"
                  />
                  <div className="absolute inset-0 bg-white/10" />
                  <div className="absolute top-4 left-4 bg-white shadow-md border border-neutral-100 px-3 py-1.5 rounded-full text-xs font-bold text-neutral-800 flex items-center gap-1">
                    <Map className="w-3.5 h-3.5 text-[#C05C38]" />
                    All 5 days - 14 pins
                  </div>
                </div>
              ) : (
                <MapWidget tripId={tripId} />
              )}

              {/* Trip Summary Widget */}
              <div className="bg-white rounded-3xl border border-neutral-100 p-6 shadow-[0_10px_40px_rgba(87,72,53,0.02)] space-y-4">
                <h3 className="font-bold text-neutral-900 text-lg pb-2 border-b border-neutral-100">
                  Trip Summary
                </h3>
                
                <div className="space-y-3">
                  {isMock ? (
                    <>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-neutral-500 font-medium">Est. Budget</span>
                        <span className="font-bold text-neutral-900">$4,850</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-neutral-500 font-medium">Hoshinoya Ryokan</span>
                        <span className="flex items-center text-amber-500 font-bold gap-0.5">
                          {[...Array(5)].map((_, i) => (<Star key={i} className="w-3.5 h-3.5 fill-current" />))}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-neutral-500 font-medium">JR Pass + Private Transfers</span>
                        <span className="font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded text-xs uppercase">Included</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-neutral-500 font-medium">Destination</span>
                        <span className="font-bold text-neutral-900">{destination}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-neutral-500 font-medium">Duration</span>
                        <span className="font-bold text-neutral-900">{durationText}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-neutral-500 font-medium">Travellers</span>
                        <span className="font-bold text-neutral-900">{travelersCount}</span>
                      </div>
                      {trip?.budget && (
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-neutral-500 font-medium">Budget</span>
                          <span className="font-bold text-neutral-900">${trip.budget.toLocaleString()}</span>
                        </div>
                      )}
                      {activeItinerary && (
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-neutral-500 font-medium">AI Version</span>
                          <span className="font-bold text-green-600 bg-green-50 px-2 py-0.5 rounded text-xs">v{activeItinerary.version}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* AI Recommendation Widget */}
              <div className="bg-[#2E1E12] rounded-3xl p-6 shadow-xl space-y-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#C05C38]" />
                  <h3 className="font-bold text-base text-[#FAF6EE]">AI Recommendation</h3>
                </div>

                <div className="flex gap-4 bg-white/5 rounded-2xl p-4 border border-white/5">
                  <div className="w-16 h-16 rounded-xl overflow-hidden flex-shrink-0 bg-white/10 relative">
                    <div className="absolute inset-0">
                      <DynamicImage
                        title="Culture Performance"
                        destination={destination}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-sm text-[#FAF6EE]">Private Geisha Performance</h4>
                    <p className="text-[#FAF6EE]/60 text-xs mt-1 leading-normal">
                      An intimate evening of traditional dance & shamisen in a Gion tea house.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div className="text-sm">
                    <span className="text-[#FAF6EE]/50 block text-xs">Cost</span>
                    <span className="font-bold text-[#C05C38]">+$320</span>
                    <span className="text-[#FAF6EE]/60"> / person</span>
                  </div>

                  <button className="h-10 px-5 rounded-full bg-[#C05C38] hover:bg-[#A84A28] text-white text-xs font-bold shadow-md transition">
                    + Add to Trip
                  </button>
                </div>
              </div>

            </div>
          </div>

        </div>
      )}

      {/* ==================== 2. BUILDER VIEW (IMAGE 2) ==================== */}
      {layoutMode === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 pb-12 min-h-[calc(100vh-64px)] items-stretch">
          
          {/* Left Column: Sidebar Details & Days Selector (3 spans) */}
          <div className="lg:col-span-3 space-y-4 flex flex-col justify-start">
            
            {/* Trip Details Card */}
            <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-5 shadow-[0_4px_20px_rgba(87,72,53,0.02)] space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#C05C38]/10 flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-5 h-5 text-[#C05C38]" />
                </div>
                <div>
                  <h2 className="font-serif font-bold text-neutral-900 text-xl leading-snug">
                    {destination}
                  </h2>
                  <p className="text-neutral-500 text-xs font-medium">{durationText}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-neutral-500 text-xs font-semibold border-t border-neutral-50 pt-3">
                <span>📅 {datesText}</span>
                <span>•</span>
                <span>👥 {travelersCount} Travelers</span>
              </div>
            </div>

            {/* Days list selector menu */}
            <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-4 shadow-[0_4px_20px_rgba(87,72,53,0.02)] space-y-2 flex-1">
              <span className="text-neutral-500 font-bold text-[10px] uppercase tracking-wider px-1 block mb-2">
                Itinerary Days
              </span>
              
              <div className="space-y-1.5">
                {currentItineraryDays.map((day) => {
                  const isActive = selectedDay === day.day;
                  return (
                    <button
                      key={day.day}
                      onClick={() => setSelectedDay(day.day)}
                      className={`w-full rounded-xl p-3 text-left transition flex items-center justify-between border ${
                        isActive
                          ? 'bg-[#C05C38] border-[#C05C38] text-white shadow-md'
                          : 'bg-white hover:bg-neutral-50 border-neutral-100 text-neutral-700'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="font-semibold text-xs opacity-75">
                          Day {day.day}
                        </div>
                        <div className="font-bold text-sm truncate mt-0.5">
                          {day.title}
                        </div>
                      </div>
                      
                      {day.day < selectedDay ? (
                        <CheckCircle2 className={`w-4 h-4 ${isActive ? 'text-white' : 'text-green-500'}`} />
                      ) : (
                        <ChevronRight className="w-4 h-4 opacity-50" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Toggle back to Editorial View */}
              <button
                onClick={() => setLayoutMode('editorial')}
                className="w-full h-11 border border-neutral-200 hover:bg-neutral-50 rounded-xl font-semibold text-xs text-neutral-600 flex items-center justify-center gap-1.5 transition mt-6"
              >
                <Eye className="w-4 h-4" />
                Back to Editorial
              </button>
            </div>
          </div>

          {/* Center Column: Activities Editor & Assistant (4 spans) */}
          <div className="lg:col-span-4 bg-white rounded-3xl border border-neutral-100 p-6 shadow-[0_10px_40px_rgba(87,72,53,0.02)] flex flex-col justify-between min-h-[500px]">
            
            {/* Header */}
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-neutral-100 mb-6">
                <div>
                  <span className="text-neutral-500 font-semibold text-xs tracking-wider uppercase">
                    Day {selectedDay}
                  </span>
                  <h2 className="text-2xl font-serif font-bold text-neutral-900 mt-0.5">
                    {currentItineraryDays[selectedDay - 1]?.title || 'Day Plan'}
                  </h2>
                </div>

                <button className="h-9 px-4 bg-[#C05C38]/10 text-[#C05C38] font-bold text-xs rounded-xl hover:bg-[#C05C38]/20 transition flex items-center gap-1">
                  <Wand2 className="w-3.5 h-3.5" />
                  Optimize Day
                </button>
              </div>

              {/* Timeline stop items list */}
              <div className="space-y-4">
                {(currentItineraryDays[selectedDay - 1]?.activities || []).map((act: any, index: number) => (
                  <div key={index} className="group relative">
                    
                    {/* Activity Item Card */}
                    <div className="flex items-start gap-4 bg-neutral-50/60 rounded-2xl p-4 border border-neutral-100 hover:border-neutral-200 transition">
                      <div className="font-bold text-sm text-neutral-700 w-12 flex-shrink-0 pt-0.5">
                        {act.time}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <h4 className="font-bold text-neutral-950 text-base truncate">
                            {act.title}
                          </h4>
                          <span className="text-[9px] font-bold uppercase bg-neutral-200/50 text-neutral-500 px-1.5 py-0.5 rounded">
                            {act.category}
                          </span>
                        </div>
                        <p className="text-neutral-500 text-xs mt-1.5 leading-relaxed">
                          {act.description}
                        </p>
                      </div>

                      {/* Edit / Delete control icons */}
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button className="p-1.5 rounded-lg hover:bg-neutral-200 text-neutral-500 hover:text-neutral-700 transition">
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button className="p-1.5 rounded-lg hover:bg-red-50 text-neutral-500 hover:text-red-600 transition">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Timeline Add Activity Line Segment Indicator */}
                    <div className="flex justify-center my-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button className="h-6 px-3 bg-white border border-neutral-200 rounded-full text-[10px] font-semibold text-neutral-500 hover:border-[#C05C38] hover:text-[#C05C38] flex items-center gap-1 shadow-sm transition">
                        <Plus className="w-3 h-3" /> Add activity
                      </button>
                    </div>
                  </div>
                ))}

                {/* Empty State / Bottom Add activity button */}
                {(!currentItineraryDays[selectedDay - 1]?.activities || currentItineraryDays[selectedDay - 1].activities.length === 0) && (
                  <div className="text-center py-10 border-2 border-dashed border-neutral-100 rounded-2xl">
                    <p className="text-neutral-500 text-xs">No activities planned for this day yet.</p>
                  </div>
                )}
                <button className="w-full h-11 border border-dashed border-neutral-200 hover:border-[#C05C38] rounded-2xl text-xs font-semibold text-neutral-500 hover:text-[#C05C38] flex items-center justify-center gap-1.5 transition">
                  <Plus className="w-4 h-4" /> Add activity
                </button>
              </div>
            </div>

            {/* Bottom prompt editor form */}
            <form onSubmit={handleAiAdjust} className="mt-8 border-t border-neutral-100/60 pt-4 flex items-center gap-2">
              <input
                type="text"
                placeholder="Ask AI to adjust your day..."
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                disabled={isSubmittingPrompt}
                className="flex-1 h-12 bg-neutral-50 border border-neutral-100 rounded-xl px-4 text-sm text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-[#C05C38] focus:ring-1 focus:ring-[#C05C38]"
              />
              <button
                type="submit"
                disabled={isSubmittingPrompt || !aiPrompt.trim()}
                className="w-12 h-12 rounded-xl bg-[#C05C38] hover:bg-[#A84A28] text-white flex items-center justify-center flex-shrink-0 transition shadow-md disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Right Column: Map & Day Statistics Summary (3 spans) */}
          <div className="lg:col-span-3 space-y-4 flex flex-col justify-start">
            
            {/* Map Area */}
            <div className="rounded-2xl overflow-hidden flex-1 min-h-[220px]">
              {isMock ? (
                <div className="relative w-full h-full min-h-[220px] bg-neutral-100 border border-neutral-200/50 rounded-2xl">
                  <Image
                    src="https://images.unsplash.com/photo-1524661135-423995f22d0b?auto=format&fit=crop&w=600&q=80"
                    alt="Map graphics routes"
                    width={1200}
                    height={675}
                    unoptimized
                    loading="lazy"
                    className="absolute inset-0 w-full h-full object-cover opacity-80"
                  />
                  <div className="absolute inset-0 bg-white/5" />
                  <div className="absolute top-4 left-4 bg-white shadow-md border border-neutral-100 px-3 py-1.5 rounded-full text-xs font-bold text-neutral-800 flex items-center gap-1">
                    <Map className="w-3.5 h-3.5 text-[#C05C38]" />
                    Arashiyama Route
                  </div>
                </div>
              ) : (
                <MapWidget tripId={tripId} />
              )}
            </div>

            {/* Day Summary statistics card */}
            <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-5 shadow-[0_4px_20px_rgba(87,72,53,0.02)] space-y-4">
              <h3 className="font-bold text-neutral-900 text-base pb-2 border-b border-neutral-100">
                Day Summary
              </h3>
              
              <div className="space-y-3 text-sm font-semibold">
                <div className="flex justify-between items-center">
                  <span className="text-neutral-500 font-medium">🚶 Walking Distance</span>
                  <span className="text-neutral-950">4.2 km</span>
                </div>
                
                <div className="flex justify-between items-center">
                  <span className="text-neutral-500 font-medium">Est. Cost</span>
                  <span className="text-neutral-950">¥18,400</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-neutral-500 font-medium">🌤️ Weather</span>
                  <span className="text-neutral-950">18°C • Sunny</span>
                </div>
              </div>

              {/* Action Button */}
              <button className="w-full h-11 bg-[#2E1E12] text-[#FAF6EE] hover:bg-[#3E2E22] rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition mt-6">
                <Download className="w-4 h-4" />
                Export Itinerary
              </button>
            </div>
          </div>

        </div>
      )}

    </div>
  );
}
