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
import { Sparkles, MapPin, Users, Calendar, Edit3, Eye, Share2, Download, Plus, Edit, Trash2, Send, Wand2, ChevronRight, CheckCircle2, Loader2, ArrowLeft } from 'lucide-react';
import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';

const TripLocationsMap = dynamic(() => import('@/components/TripLocationsMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[260px] rounded-3xl border border-line bg-white flex items-center justify-center text-neutral-500 text-sm">
      <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading map...
    </div>
  ),
});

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
      <div className="w-full h-[260px] rounded-3xl border border-line bg-white flex items-center justify-center text-neutral-500 text-sm">
        <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading map...
      </div>
    );
  }

  const locations = mapData?.locations ?? [];

  return (
    <TripLocationsMap locations={locations} heightClass="h-[260px]" />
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
    enabled: !!tripId,
  });

  // Fetch actual Itineraries from database
  const { data: itineraries = [], isLoading: isItineraryLoading } = useQuery({
    queryKey: ['itineraries', tripId],
    queryFn: () => itineraryService.getTripItineraries(tripId),
    enabled: !!tripId,
  });

  // Fetch actual Participants
  const { data: participants = [] } = useQuery({
    queryKey: ['participants', tripId],
    queryFn: () => participantService.getTripParticipants(tripId),
    enabled: !!tripId,
  });

  // Fetch questionnaires for this trip
  const { data: questionnaires = [] } = useQuery({
    queryKey: ['questionnaires', tripId],
    queryFn: () => questionnaireService.getTripQuestionnaires(tripId),
    enabled: !!tripId,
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


  // Dynamic values
  const destination = trip?.destinations?.[0] || trip?.destination || 'Your Trip';
  const tripDays = trip ? differenceInCalendarDays(parseISO(trip.end_date), parseISO(trip.start_date)) + 1 : 0;
  const durationText = trip ? `${tripDays} ${tripDays === 1 ? 'day' : 'days'}` : 'Planning';
  const datesText = trip ? `${format(parseISO(trip.start_date), 'MMM d')} — ${format(parseISO(trip.end_date), 'MMM d, yyyy')}` : '';
  const seasonText = trip ? format(parseISO(trip.start_date), 'MMMM yyyy') : '';
  // The API already lists the owner, so an empty list still means one traveler.
  // Pending invitees aren't travelling yet.
  const travelersCount = Math.max(1, participants.filter((p: { status?: string }) => p.status === 'accepted').length);
  const travelersLabel = `${travelersCount} ${travelersCount === 1 ? 'traveller' : 'travellers'}`;
  const activeItinerary = itineraries[0] || null;

  // Process itinerary schedule
  // Order a day's stops by clock time; words like "Lunch" or "Evening" get their usual hour.
  const timeRank = (t: string) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(t);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    const words: Record<string, number> = { breakfast: 480, morning: 600, lunch: 750, daytime: 780, afternoon: 900, evening: 1110, dinner: 1170, night: 1260 };
    const key = Object.keys(words).find((w) => t.toLowerCase().includes(w));
    return key ? words[key] : 780;
  };
  const currentItineraryDays = useMemo(() => {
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
          });
        });
      }
      if (day.restaurants) {
        day.restaurants.forEach((rest: any) => {
          items.push({
            time: rest.meal || 'Meal',
            category: 'Food',
            title: rest.name || 'Restaurant Dining',
            description: [rest.cuisine, rest.specialty && `Try: ${rest.specialty}`].filter(Boolean).join(' · '),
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
          });
        });
      }
      return {
        day: day.day,
        title: day.title || `Day ${day.day}`,
        date: `Day ${day.day}`,
        activities: items.sort((a, b) => timeRank(a.time) - timeRank(b.time)),
      };
    });
  }, [activeItinerary]);

  const stopsCount = currentItineraryDays.reduce((total, day) => total + day.activities.length, 0);

  const handleAiAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;

    setIsSubmittingPrompt(true);
    logger.userAction('AI Itinerary adjust requested', 'Chat Input', {
      component: 'TripItineraryPage',
      prompt: aiPrompt,
    });

    try {
      if (activeItinerary) {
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
  if (!isItineraryLoading && itineraries.length === 0) {
    const hasQuestionnaire = questionnaires.length > 0;
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center bg-fog relative p-4">
        <Link 
          href={`/trips/${tripId}`} 
          className="absolute top-6 left-6 inline-flex items-center gap-2 px-4 py-2 bg-white text-neutral-900 border border-neutral-200 rounded-full text-sm font-medium hover:bg-neutral-50 transition-colors shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Trip
        </Link>

        <div className="max-w-md w-full bg-white rounded-3xl border border-neutral-100 p-8 text-center shadow-[0_10px_40px_rgba(87,72,53,0.03)] mt-12">
          <div className="w-16 h-16 bg-signal/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-8 h-8 text-ink" />
          </div>
          <h3 className="mb-2 font-serif text-2xl text-neutral-950">No plan yet</h3>
          <p className="text-neutral-500 text-sm mb-6">
            Generate a day-by-day plan from your dates, destination and the group&apos;s preferences.</p>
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
              className="w-full h-12 bg-signal text-white hover:bg-signal-hover rounded-xl font-semibold flex items-center justify-center gap-2 shadow-lg transition"
            >
              {generateMutation.isPending
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Planning itinerary...</>
                : <><Sparkles className="w-4 h-4" /> Generate the plan</>}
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
  if (isItineraryLoading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center bg-fog">
        <Loader2 className="w-8 h-8 animate-spin text-ink" />
      </div>
    );
  }

  const handleShare = async () => {
    const token = trip?.share_token;
    const url = token ? `${window.location.origin}/shared/${token}` : window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: trip?.name || destination, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success(token ? 'Public link copied' : 'Link copied. Only people on this trip can open it.');
    } catch (err) {
      if ((err as DOMException)?.name !== 'AbortError') toast.error('Could not share the link. Copy it from the address bar instead.');
    }
  };

  return (
    <div className="w-full min-h-screen bg-fog font-sans">
      
      {/* ==================== 1. EDITORIAL LAYOUT (IMAGE 3) ==================== */}
      {layoutMode === 'editorial' && (
        <div className="space-y-8 pb-16">
          
          {/* Header Cover Banner */}
          <div className="relative isolate overflow-hidden rounded-[28px] bg-forest shadow-[0_30px_60px_-30px_rgba(11,46,40,0.55)] print:min-h-0 print:rounded-none print:bg-white print:shadow-none">
            <DynamicImage
              title={destination}
              destination=""
              size="800x500"
              className="absolute inset-0 -z-10 w-full h-full object-cover print:hidden"
            />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest via-forest/45 to-forest/10 print:hidden" />
            
            <Link 
              href={`/trips/${tripId}`} 
              aria-label="Back to trip"
              className="absolute left-6 top-6 z-20 rounded-full md:left-8 md:top-8 border border-white/25 bg-white/10 p-2 backdrop-blur-md transition-colors hover:bg-white/20 print:hidden"
            >
              <ArrowLeft className="w-5 h-5 text-white" />
            </Link>

            {/* Header Overlays */}
            <div className="flex min-h-[22rem] flex-col justify-between gap-10 p-6 md:p-8 print:min-h-0 print:p-0">
              <div className="flex flex-wrap gap-2 pl-12 print:hidden">
                <span className="inline-flex items-center gap-1 rounded-full bg-brass px-3 py-1 text-xs font-medium text-white">
                  <Sparkles className="h-3 w-3" /> Planned with AI
                </span>
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur-md">
                  {seasonText}
                </span>
              </div>

              <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div className="space-y-1 text-white print:text-neutral-950">
                  <p className="text-lg text-white/80 first-letter:uppercase print:text-neutral-600">{durationText} in</p>
                  <h1 className="font-serif text-5xl capitalize md:text-6xl">
                    {destination}
                  </h1>
                  
                  <div className="figures flex flex-wrap items-center gap-x-5 gap-y-1 pt-3 text-sm text-white/75 print:text-neutral-600">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      {datesText}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      {travelersLabel}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      {stopsCount} {stopsCount === 1 ? 'stop' : 'stops'}
                    </span>
                  </div>
                </div>

                {/* Banner Buttons */}
                <div className="flex flex-wrap gap-2.5 print:hidden">
                  <button type="button" onClick={handleShare} className="flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 text-sm font-medium text-white backdrop-blur-md transition hover:bg-white/20">
                    <Share2 className="w-3.5 h-3.5" />
                    Share
                  </button>
                  <button type="button" onClick={() => window.print()} className="flex h-10 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 text-sm font-medium text-white backdrop-blur-md transition hover:bg-white/20">
                    <Download className="w-3.5 h-3.5" />
                    Save as PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutMode('builder')}
                    className="flex h-10 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-ink transition hover:bg-white/90"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit plan
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky day tabs */}
          <div className="sticky top-14 z-10 flex items-center gap-4 border-b border-line bg-fog/90 md:top-0 py-3 backdrop-blur-md print:hidden">
            <span className="shrink-0 whitespace-nowrap text-sm text-neutral-500">Jump to</span>
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {currentItineraryDays.map((day) => (
                <button
                  key={day.day}
                  onClick={() => scrollToDaySection(day.day)}
                  className={`h-9 shrink-0 whitespace-nowrap px-4 rounded-full text-sm font-medium transition ${
                    selectedDay === day.day
                      ? 'bg-forest text-white'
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
                    <div className="figures flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-forest text-base font-medium text-white">
                      {day.day}
                    </div>
                    <div>
                      <h2 className="font-serif text-2xl leading-tight text-neutral-950">
                        {day.title}
                      </h2>
                      <p className="text-xs text-neutral-500 font-medium">
                        {day.activities.length} {day.activities.length === 1 ? 'stop' : 'stops'}{day.date && isValid(parseISO(day.date)) ? `, ${format(parseISO(day.date), 'EEEE d MMMM')}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Day Activities Timeline */}
                  <div className="pl-5 border-l-2 border-neutral-200/80 ml-5 space-y-8">
                    {day.activities.map((act, index) => (
                      <div key={index} className="relative flex flex-col md:flex-row gap-5 items-start">
                        {/* Timeline dot */}
                        <div className="absolute -left-[27px] top-1.5 w-3.5 h-3.5 rounded-full bg-white border-2 border-ink" />
                        
                        {/* Card Details */}
                        <div className="flex-1 space-y-1 pr-4 min-w-0">
                          <div className="flex items-center gap-2.5 text-xs">
                            <span className="font-semibold text-neutral-800">{act.time}</span>
                            <span className="rounded-full bg-signal/10 px-2 py-0.5 text-[11px] font-medium capitalize text-ink">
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
                            className="inline-flex items-center gap-1 text-ink text-xs font-semibold hover:underline pt-2"
                          >
                            <MapPin className="w-3 h-3" />
                            View on map
                          </a>
                        </div>

                        {/* Card Image */}
                        <div className="w-32 h-20 rounded-xl overflow-hidden bg-neutral-100 flex-shrink-0">
                                                      <DynamicImage
                              title={act.title}
                              destination={destination}
                              className="w-full h-full"
                            />
                          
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
                              <MapWidget tripId={tripId} />
              

              {/* Trip Summary Widget */}
              <div className="space-y-4 rounded-3xl border border-line bg-white p-6">
                <h3 className="border-b border-line pb-2 font-serif text-xl text-neutral-950">
                  Trip summary
                </h3>
                
                <div className="space-y-3">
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
                          <span className="text-neutral-500 font-medium">Plan version</span>
                          <span className="font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded text-xs">v{activeItinerary.version}</span>
                        </div>
                      )}
                    </>
                  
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
                <div className="w-10 h-10 rounded-xl bg-signal/10 flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-5 h-5 text-ink" />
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
                <span>👥 {travelersLabel}</span>
              </div>
            </div>

            {/* Days list selector menu */}
            <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-4 shadow-[0_4px_20px_rgba(87,72,53,0.02)] space-y-2 flex-1">
              <span className="mb-2 block px-1 text-sm text-neutral-500">
                Days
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
                          ? 'bg-signal border-ink text-white shadow-md'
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
                        <CheckCircle2 className={`w-4 h-4 ${isActive ? 'text-white' : 'text-emerald-500'}`} />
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
                  <span className="text-sm text-neutral-500">
                    Day {selectedDay}
                  </span>
                  <h2 className="text-2xl font-serif font-bold text-neutral-900 mt-0.5">
                    {currentItineraryDays[selectedDay - 1]?.title || 'Day Plan'}
                  </h2>
                </div>

                <button className="h-9 px-4 bg-signal/10 text-ink font-bold text-xs rounded-xl hover:bg-signal/20 transition flex items-center gap-1">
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
                          <span className="rounded-full bg-neutral-200/60 px-2 py-0.5 text-[11px] capitalize text-neutral-600">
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
                      <button className="h-6 px-3 bg-white border border-neutral-200 rounded-full text-[10px] font-semibold text-neutral-500 hover:border-ink hover:text-ink flex items-center gap-1 shadow-sm transition">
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
                <button className="w-full h-11 border border-dashed border-neutral-200 hover:border-ink rounded-2xl text-xs font-semibold text-neutral-500 hover:text-ink flex items-center justify-center gap-1.5 transition">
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
                className="flex-1 h-12 bg-neutral-50 border border-neutral-100 rounded-xl px-4 text-sm text-neutral-900 placeholder-neutral-400 outline-none transition focus:border-ink focus:ring-1 focus:ring-signal"
              />
              <button
                type="submit"
                disabled={isSubmittingPrompt || !aiPrompt.trim()}
                className="w-12 h-12 rounded-xl bg-signal hover:bg-signal-hover text-white flex items-center justify-center flex-shrink-0 transition shadow-md disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Right Column: Map & Day Statistics Summary (3 spans) */}
          <div className="lg:col-span-3 space-y-4 flex flex-col justify-start">
            
            {/* Map Area */}
            <div className="rounded-2xl overflow-hidden flex-1 min-h-[220px]">
                              <MapWidget tripId={tripId} />
              
            </div>

            {/* Day Summary statistics card */}
            <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-5 shadow-[0_4px_20px_rgba(87,72,53,0.02)] space-y-4">
              <h3 className="border-b border-line pb-2 font-serif text-xl text-neutral-950">
                Day summary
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
              <button className="w-full h-11 bg-ink text-fog hover:bg-ink rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition mt-6">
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
