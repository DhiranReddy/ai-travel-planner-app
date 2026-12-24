'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import { tripService } from '@/lib/trip-service';
import { itineraryService } from '@/lib/itinerary-service';
import { participantService } from '@/lib/participant-service';
import { mapsService } from '@/lib/maps-service';
import { useQuestionnaireStatus } from '@/lib/use-questionnaire-status';
import { QuestionnaireRequired } from '@/components/QuestionnaireRequired';
import DynamicImage from '@/components/DynamicImage';
import { GeneratingPlan } from '@/components/GeneratingPlan';
import { PlanEditor } from '@/components/itinerary/PlanEditor';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { authService } from '@/lib/auth-service';
import { formatCurrency } from '@/lib/currency';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import { Sparkles, MapPin, Users, Calendar, Edit3, Share2, Download, Loader2, RefreshCw, AlertTriangle, ChevronRight } from 'lucide-react';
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
    // Places still being looked up arrive on the next request.
    refetchInterval: (q) => (q.state.data?.pending && q.state.dataUpdateCount < 12 ? 5000 : false),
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
    <TripLocationsMap locations={locations} pending={mapData?.pending} heightClass="h-[260px]" />
  );
}

export default function TripItineraryPage() {
  const params = useParams();
  const tripId = params?.id as string;
  const queryClient = useQueryClient();

  const router = useRouter();
  const askConfirm = useConfirm();
  const [layoutMode, setLayoutMode] = useState<'editorial' | 'builder'>('editorial');
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const currency = authService.getStoredUser()?.currency_preference || 'USD';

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

  // Plans are built from the questionnaire, so Generate waits until it is answered.
  const questionnaireStatus = useQuestionnaireStatus(tripId);

  // A plan started earlier (even before a reload) keeps generating on the server: pick it back up.
  const { data: genStatus } = useQuery({
    queryKey: ['itinerary-generation', tripId],
    queryFn: () => itineraryService.getGenerationStatus(tripId),
    enabled: !!tripId,
    refetchInterval: (q) => (q.state.data?.generating ? 4000 : false),
  });
  const serverGenerating = !!genStatus?.generating;
  // When a plan finishes generating, load it (and its map pins).
  const wasGenerating = useRef(false);
  useEffect(() => {
    if (serverGenerating) wasGenerating.current = true;
    else if (wasGenerating.current) {
      wasGenerating.current = false;
      queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] });
      queryClient.invalidateQueries({ queryKey: ['map-locations', tripId] });
    }
  }, [serverGenerating, queryClient, tripId]);

  // Mutation to trigger AI Generation
  const generateMutation = useMutation({
    mutationFn: () => itineraryService.generateItinerary(tripId),
    // The request returns once the plan is saved, so refresh straight away.
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] });
      queryClient.invalidateQueries({ queryKey: ['map-locations', tripId] });
      queryClient.invalidateQueries({ queryKey: ['itinerary-generation', tripId] });
      setLayoutMode('editorial');
      toast.success('Your plan is ready');
    },
    onError: (err: any) => {
      if (err?.response?.status === 409) {
        // Already running (another tab, or before a reload): wait for that one.
        queryClient.invalidateQueries({ queryKey: ['itinerary-generation', tripId] });
        return;
      }
      const timedOut = err?.code === 'ECONNABORTED';
      toast.error(
        timedOut
          ? 'Planning took too long. Try again; a shorter trip is quicker.'
          : err.response?.data?.detail || "Couldn't generate the plan. Try again in a minute.",
      );
    },
  });


  // Arriving from the new-trip flow (?generate=1): start the plan once the answers are confirmed
  // saved, unless there is already a plan or one is being made.
  const startGeneration = generateMutation.mutate;
  const autoStarted = useRef(false);
  useEffect(() => {
    if (autoStarted.current) return;
    if (new URLSearchParams(window.location.search).get('generate') !== '1') return;
    if (isItineraryLoading || questionnaireStatus.isLoading || genStatus === undefined) return;
    autoStarted.current = true;
    router.replace(`/trips/${tripId}/itinerary`, { scroll: false });
    if (!itineraries.length && questionnaireStatus.answered && !genStatus.generating) startGeneration();
  }, [isItineraryLoading, questionnaireStatus.isLoading, questionnaireStatus.answered, genStatus, itineraries.length, router, tripId, startGeneration]);

  // Dynamic values
  const destination = trip?.destinations?.[0] || trip?.destination || 'Your trip';
  const tripDays = trip ? differenceInCalendarDays(parseISO(trip.end_date), parseISO(trip.start_date)) + 1 : 0;
  const durationText = trip ? `${tripDays} ${tripDays === 1 ? 'day' : 'days'}` : 'Planning';
  const datesText = trip ? `${format(parseISO(trip.start_date), 'd MMM')} to ${format(parseISO(trip.end_date), 'd MMM yyyy')}` : '';
  // The API already lists the owner, so an empty list still means one traveler.
  // Pending invitees aren't travelling yet.
  const travelersCount = Math.max(1, participants.filter((p: { status?: string }) => p.status === 'accepted').length);
  const travelersLabel = `${travelersCount} ${travelersCount === 1 ? 'traveller' : 'travellers'}`;
  const activeItinerary = itineraries[0] || null;
  const isGenerating = generateMutation.isPending || serverGenerating;
  const planDays = activeItinerary?.daily_schedule?.length ?? 0;
  const planStart = activeItinerary?.daily_schedule?.[0]?.date;
  // The trip's dates changed after this plan was made: say so instead of quietly showing a short plan.
  const planOutOfDate = !!activeItinerary && !!trip && (planDays !== tripDays || (!!planStart && planStart.slice(0, 10) !== trip.start_date.slice(0, 10)));

  const regenerate = async () => {
    const ok = await askConfirm({
      title: 'Regenerate the plan?',
      description: "WandrAI builds a new plan from the trip's dates, the group's answers and votes. The current plan stays in the version history.",
      confirmLabel: 'Regenerate',
    });
    if (ok) generateMutation.mutate();
  };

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
            title: act.activity || 'Activity stop',
            description: act.description || '',
          });
        });
      }
      if (day.restaurants) {
        day.restaurants.forEach((rest: any) => {
          items.push({
            time: rest.meal || 'Meal',
            category: 'Food',
            title: rest.name || 'Restaurant dining',
            description: [rest.cuisine, rest.specialty && `Try: ${rest.specialty}`, rest.opening_hours && `Open ${rest.opening_hours}`].filter(Boolean).join(' · '),
          });
        });
      }
      if (day.attractions) {
        day.attractions.forEach((attr: any) => {
          items.push({
            time: attr.best_time || 'Daytime',
            category: 'Sightseeing',
            title: attr.name || 'Tourist landmark',
            description: [attr.description, attr.opening_hours && `Open ${attr.opening_hours}`].filter(Boolean).join(' · '),
          });
        });
      }
      return {
        day: day.day,
        title: day.theme || day.title || `Day ${day.day}`,
        date: day.date || '',
        activities: items.sort((a, b) => timeRank(a.time) - timeRank(b.time)),
      };
    });
  }, [activeItinerary]);

  // A regenerated plan can have fewer days than the one that was open.
  const shownDay = currentItineraryDays.some((d) => d.day === selectedDay) ? selectedDay : currentItineraryDays[0]?.day;
  const stopsCount = currentItineraryDays.reduce((total, day) => total + day.activities.length, 0);

  // Wide screens show every day and the tabs scroll to one. Phones show one day at a
  // time, like a native tab strip, and bring the strip back into view.
  const dayTabsRef = useRef<HTMLDivElement>(null);
  const scrollToDaySection = (dayNum: number) => {
    setSelectedDay(dayNum);
    const oneDayAtATime = window.matchMedia('(max-width: 1023px)').matches;
    const el = oneDayAtATime ? dayTabsRef.current : document.getElementById(`editorial-day-${dayNum}`);
    if (!el) return;
    if (oneDayAtATime && el.getBoundingClientRect().top >= 0) return;
    el.scrollIntoView({ behavior: oneDayAtATime ? 'auto' : 'smooth', block: 'start' });
  };

  // Render "No Itinerary yet" state for real trips with no generated itinerary
  if (!isItineraryLoading && itineraries.length === 0) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center p-4">

        <div className="mt-12 w-full max-w-md rounded-3xl border border-line bg-white p-8 text-center">
          <div className="w-16 h-16 bg-signal/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-8 h-8 text-ink" />
          </div>
          <h3 className="mb-2 font-serif text-2xl text-neutral-950">No plan yet</h3>
          <p className="text-neutral-500 text-sm mb-6">
            Generate a day-by-day plan from your dates, destination and the group&apos;s preferences.</p>
          {isGenerating ? (
            <GeneratingPlan destination={destination} />
          ) : (
            <div className="w-full space-y-3">
              {questionnaireStatus.isLoading ? null : questionnaireStatus.answered ? (
                <>
                  <button
                    onClick={() => generateMutation.mutate()}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-signal text-sm font-medium text-white transition-colors hover:bg-signal-hover"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" /> Generate the plan
                  </button>
                  <p className="text-xs text-neutral-500">
                    Uses everyone&apos;s preference answers and votes so far. You can generate a new version later.
                  </p>
                </>
              ) : (
                <QuestionnaireRequired tripId={tripId} hasQuestionnaire={questionnaireStatus.hasQuestionnaire} />
              )}
            </div>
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

  // One way to share a trip: the dialog on the trip overview (guest link, password, revoke).
  const handleShare = () => router.push(`/trips/${tripId}?share=1`);

  return (
    <div className="w-full font-sans">
      
      {/* ==================== 1. EDITORIAL LAYOUT (IMAGE 3) ==================== */}
      {layoutMode === 'editorial' && (
        <div className="space-y-6 pb-16 md:space-y-8">
          
          {/* Plan summary and actions; the trip name lives in the shared trip header. */}
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="flex items-center gap-1.5 text-sm text-brass">
                <Sparkles className="h-3.5 w-3.5" /> Planned with AI
              </p>
              <h2 className="mt-1 font-serif text-3xl text-neutral-950 first-letter:uppercase">{durationText} in {destination}</h2>
              <div className="figures mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-neutral-500">
                <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" />{datesText}</span>
                <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{travelersLabel}</span>
                <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{stopsCount} {stopsCount === 1 ? 'stop' : 'stops'}</span>
              </div>
            </div>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 no-scrollbar md:mx-0 md:flex-wrap md:overflow-visible md:px-0 print:hidden">
              <button type="button" onClick={handleShare} className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-medium text-neutral-700 transition hover:bg-fog">
                <Share2 className="h-3.5 w-3.5" /> Share
              </button>
              <button type="button" onClick={() => window.print()} className="hidden h-10 shrink-0 items-center md:flex gap-2 rounded-full border border-line bg-white px-4 text-sm font-medium text-neutral-700 transition hover:bg-fog">
                <Download className="h-3.5 w-3.5" /> Save as PDF
              </button>
              <button type="button" onClick={regenerate} disabled={isGenerating} className="flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-medium text-neutral-700 transition hover:bg-fog disabled:opacity-50">
                <RefreshCw className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`} /> Regenerate
              </button>
              <button type="button" onClick={() => setLayoutMode('builder')} disabled={isGenerating} className="order-first flex h-10 shrink-0 items-center md:order-none gap-2 rounded-full bg-signal px-5 text-sm font-medium text-white transition hover:bg-signal-hover disabled:opacity-50">
                <Edit3 className="h-3.5 w-3.5" /> Edit plan
              </button>
            </div>
          </div>

          {isGenerating ? (
            <div className="rounded-3xl border border-line bg-white p-6 print:hidden">
              <GeneratingPlan destination={destination} />
              <p className="mt-3 text-center text-xs text-neutral-500">You can leave this page. The new plan replaces this one when it&apos;s ready.</p>
            </div>
          ) : planOutOfDate && (
            <div className="flex flex-col gap-3 rounded-3xl border border-brass/30 bg-brass-soft p-5 sm:flex-row sm:items-center sm:justify-between print:hidden">
              <p className="flex items-start gap-2 text-sm text-brass-deep">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Your trip is {durationText} from {datesText}, but this plan covers {planDays} {planDays === 1 ? 'day' : 'days'}{planStart && isValid(parseISO(planStart)) ? ` from ${format(parseISO(planStart), 'd MMM')}` : ''}. Regenerate to plan the trip as it is now.</span>
              </p>
              <button type="button" onClick={regenerate} className="h-10 shrink-0 rounded-full bg-signal px-5 text-sm font-medium text-white hover:bg-signal-hover">Regenerate</button>
            </div>
          )}

          {/* Day tabs */}
          <div ref={dayTabsRef} className="-mx-4 flex scroll-mt-32 items-center gap-4 border-b border-line px-4 py-3 md:mx-0 md:px-0 print:hidden" role="tablist" aria-label="Days">
            <span className="hidden shrink-0 whitespace-nowrap text-sm text-neutral-500 lg:inline">Jump to</span>
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {currentItineraryDays.map((day) => (
                <button
                  key={day.day}
                  type="button"
                  role="tab"
                  aria-selected={shownDay === day.day}
                  onClick={() => scrollToDaySection(day.day)}
                  className={`h-10 shrink-0 whitespace-nowrap px-4 rounded-full text-sm font-medium transition ${
                    shownDay === day.day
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
              {currentItineraryDays.map((day, dayIndex) => (
                <div
                  key={day.day}
                  id={`editorial-day-${day.day}`}
                  className={`space-y-6 scroll-mt-28 ${shownDay === day.day ? '' : 'max-lg:hidden print:block'}`}
                  onMouseEnter={(e) => { if (window.matchMedia('(hover: hover)').matches && e.currentTarget.offsetParent) setSelectedDay(day.day); }}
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
                      <div key={index} className="relative flex items-start gap-3 md:gap-5">
                        {/* Timeline dot */}
                        <div className="absolute -left-[27px] top-1.5 w-3.5 h-3.5 rounded-full bg-white border-2 border-ink" />
                        
                        {/* Card Details */}
                        <div className="flex-1 space-y-1 min-w-0 md:pr-4">
                          <div className="flex items-center gap-2.5 text-xs">
                            <span className="font-semibold text-neutral-800">{act.time}</span>
                            <span className="rounded-full bg-signal/10 px-2 py-0.5 text-[11px] font-medium capitalize text-ink">
                              {act.category}
                            </span>
                          </div>
                          
                          <h3 className="font-bold text-neutral-900 text-base leading-snug md:text-lg">
                            {act.title}
                          </h3>
                          
                          <p className="text-neutral-500 text-sm leading-relaxed pr-2">
                            {act.description}
                          </p>

                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(act.title + ' ' + destination)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex min-h-10 items-center gap-1.5 text-ink text-[13px] font-semibold hover:underline"
                          >
                            <MapPin className="w-3 h-3" />
                            View on map
                          </a>
                        </div>

                        {/* Card Image */}
                        <div className="h-20 w-20 flex-shrink-0 overflow-hidden rounded-xl bg-neutral-100 md:w-32">
                                                      <DynamicImage
                              title={act.title}
                              destination={destination}
                              category={`${act.category ?? ''} ${act.title}`}
                              className="w-full h-full"
                            />
                          
                        </div>
                      </div>
                    ))}
                  </div>
                  {currentItineraryDays[dayIndex + 1] && (
                    <button
                      type="button"
                      onClick={() => scrollToDaySection(currentItineraryDays[dayIndex + 1].day)}
                      className="flex h-12 w-full items-center justify-between rounded-2xl bg-fog px-4 text-left text-sm font-medium text-ink lg:hidden print:hidden"
                    >
                      <span className="min-w-0 truncate">Day {currentItineraryDays[dayIndex + 1].day}: {currentItineraryDays[dayIndex + 1].title}</span>
                      <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Right Column: Sticky Maps & Widgets (2 spans) */}
            <div className="lg:col-span-2 space-y-6 lg:sticky lg:top-28">
              
              {/* Live Map */}
                              <MapWidget tripId={tripId} />
              

              {/* Trip Summary Widget */}
              <div className="hidden space-y-4 rounded-3xl border border-line bg-white p-6 lg:block">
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
                          <span className="font-bold text-neutral-900">{formatCurrency(trip.budget, currency)}</span>
                        </div>
                      )}
                      {activeItinerary && (
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-neutral-500 font-medium">Plan version</span>
                          <span className="font-bold text-signal bg-mint-soft px-2 py-0.5 rounded text-xs">v{activeItinerary.version}</span>
                        </div>
                      )}
                    </>
                  
                </div>
              </div>


            </div>
          </div>

        </div>
      )}

      {layoutMode === 'builder' && activeItinerary && (
        <PlanEditor
          key={activeItinerary.id + activeItinerary.updated_at}
          itinerary={activeItinerary}
          currency={currency}
          onClose={() => setLayoutMode('editorial')}
          onSaved={() => queryClient.invalidateQueries({ queryKey: ['itineraries', tripId] })}
          onRegenerateRequest={regenerate}
        />
      )}

    </div>
  );
}
