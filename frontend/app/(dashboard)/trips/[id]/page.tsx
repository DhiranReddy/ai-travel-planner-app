'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tripService, type Trip } from '@/lib/trip-service';
import { questionnaireService } from '@/lib/questionnaire-service';
import { itineraryService } from '@/lib/itinerary-service';
import { participantService } from '@/lib/participant-service';
import { expenseService } from '@/lib/expense-service';
import { formatCurrency } from '@/lib/currency';
import { logger } from '@/lib/logger';
import { authService } from '@/lib/auth-service';
import { toast } from 'sonner';
import Link from 'next/link';
import { differenceInCalendarDays, format, formatDistanceToNow, parseISO } from 'date-fns';

interface ApiError {
  response?: { data?: { detail?: string } };
  message?: string;
}
import ShareDialog from './components/ShareDialog';
import WeatherWidget from '@/components/WeatherWidget';
import DynamicImage from '@/components/DynamicImage';
import TripSectionNav from '@/components/TripSectionNav';
import {
  ArrowLeft,
  MapPin,
  Users,
  Edit,
  Trash2,
  CheckCircle2,
  Sparkles,
  ClipboardList,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  MessageSquareDot,
  Copy,
  Loader2,
  Crown,
  Share2,
  Globe,
  Lock,
} from 'lucide-react';
import { parseTimestamp } from '@/lib/utils';

function tripLength(startDate: string, endDate: string) {
  return differenceInCalendarDays(parseISO(endDate), parseISO(startDate)) + 1;
}

function getCountdownInfo(startDate: string, endDate: string) {
  // Calendar days in local time: Mar 10 – Mar 13 is a 4-day trip.
  const today = new Date();
  const start = parseISO(startDate);
  const end = parseISO(endDate);
  const daysUntil = differenceInCalendarDays(start, today);
  const tripLen = tripLength(startDate, endDate);
  if (differenceInCalendarDays(today, end) > 0) return null;
  if (daysUntil <= 0) return { days: null, label: 'Currently underway', sub: `${tripLen} day trip`, kind: 'active' as const };
  if (daysUntil === 1) return { days: 1, label: 'day until departure', sub: 'Tomorrow!', kind: 'urgent' as const };
  return { days: daysUntil, label: daysUntil === 1 ? 'day until departure' : 'days until departure', sub: `${tripLen} day trip`, kind: daysUntil <= 7 ? 'urgent' as const : 'normal' as const };
}

export default function TripDetailPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;
  const isNewTrip = searchParams?.get('new') === 'true';
  const questionnaireAttempted = useRef<string | null>(null);
  const [showAnswers, setShowAnswers] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [deleteConfirming, setDeleteConfirming] = useState(false);

  useEffect(() => {
    logger.componentMount('TripDetailPage', { tripId });
    return () => logger.componentUnmount('TripDetailPage');
  }, [tripId]);

  // Force fresh questionnaire + response data every time the page is visited
  useEffect(() => {
    if (tripId) {
      queryClient.invalidateQueries({ queryKey: ['questionnaires', tripId] });
    }
  }, [tripId, queryClient]);

  const { data: trip, isLoading } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const { data: questionnaires = [] } = useQuery({
    queryKey: ['questionnaires', tripId],
    queryFn: () => questionnaireService.getTripQuestionnaires(tripId),
    enabled: !!tripId,
    refetchOnMount: 'always',
    staleTime: 0,
  });

  const firstQuestionnaire = questionnaires[0] ?? null;

  // Fetch itineraries for this trip — show latest version on dashboard
  const { data: itineraries = [] } = useQuery({
    queryKey: ['itineraries', tripId],
    queryFn: () => itineraryService.getTripItineraries(tripId),
    enabled: !!tripId,
  });
  const latestItinerary = itineraries.length
    ? itineraries.reduce((a, b) => (a.version >= b.version ? a : b))
    : null;

  const { data: rawParticipants = [] } = useQuery({
    queryKey: ['participants', tripId],
    queryFn: () => participantService.getTripParticipants(tripId),
    enabled: !!tripId,
  });

  // Exclude the current user from the visible participants list
  const currentUserEmail: string = (() => {
    try { return JSON.parse(localStorage.getItem('user') || '{}').email ?? ''; } catch { return ''; }
  })();
  const participants = rawParticipants.filter(
    (p) => p.email.toLowerCase() !== currentUserEmail.toLowerCase()
  );

  // Fetch expense summary for budget tracking
  const { data: expenseSummary } = useQuery({
    queryKey: ['expense-summary', tripId],
    queryFn: () => expenseService.getTripExpenseSummary(tripId),
    enabled: !!tripId,
  });

  // Independent query — definitive source of truth for done/awaiting status
  const { data: directResponses = [] } = useQuery({
    queryKey: ['questionnaire-responses', firstQuestionnaire?.id],
    queryFn: () => questionnaireService.getResponses(firstQuestionnaire!.id),
    enabled: !!firstQuestionnaire?.id,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    staleTime: 0,
  });

  // Prefer the direct query; fall back to embedded data if available
  const questionnaireResponses =
    directResponses.length > 0 ? directResponses : (firstQuestionnaire?.responses ?? []);

  const createDefaultQuestionnaire = useCallback(async () => {
    try {
      const defaultQuestions = [
        { question_text: 'Are you traveling solo or with a group?', question_type: 'multiple_choice', options: ['Solo trip', 'Couple', 'Small group (3–5)', 'Large group (6+)', 'Family with kids'], required: true },
        { question_text: 'What is your budget range per person?', question_type: 'multiple_choice', options: ['Under $500', '$500–1,000', '$1,000–2,000', '$2,000–5,000', '$5,000+'], help_text: 'This helps us recommend appropriate accommodations and activities', required: true },
        { question_text: 'What type of accommodation do you prefer?', question_type: 'multiple_choice', options: ['Budget hostel', 'Mid-range hotel', 'Luxury hotel', 'Airbnb/Vacation rental', 'Boutique hotel'], required: true },
        { question_text: 'What is your preferred travel pace?', question_type: 'multiple_choice', options: ['Relaxed — lots of downtime', 'Moderate — balanced itinerary', 'Fast-paced — see everything'], required: true },
        { question_text: 'What activities interest you most?', question_type: 'multi_select', options: ['Cultural sites & museums', 'Adventure & outdoor activities', 'Food & dining experiences', 'Shopping & markets', 'Nightlife & entertainment', 'Beach & relaxation', 'Photography & sightseeing'], help_text: 'Select all that apply', required: false },
        { question_text: 'What is your physical activity level?', question_type: 'multiple_choice', options: ['Low — prefer easy walks & rides', 'Moderate — some walking & hiking', 'High — happy with long hikes & active days'], required: false },
        { question_text: 'What time do you usually start your day?', question_type: 'multiple_choice', options: ['Early bird (before 8am)', 'Morning (8–10am)', 'Late starter (after 10am)'], required: false },
        { question_text: 'How do you prefer to get around at the destination?', question_type: 'multi_select', options: ['Public transport', 'Taxi / ride-share', 'Rental car', 'Walking / cycling', 'Organised tours'], help_text: 'You can select multiple options', required: false },
        { question_text: 'When would you prefer arrival and departure?', question_type: 'date', help_text: 'Optional: Specific date preference for key activities', required: false },
        { question_text: 'Maximum daily walking distance (km)?', question_type: 'number', min_value: 1, max_value: 30, help_text: 'This helps us plan appropriate itineraries', required: false },
        { question_text: 'Do you have any dietary restrictions or food preferences?', question_type: 'text', required: false },
        { question_text: 'Any specific places, experiences, or events you want to include?', question_type: 'text', required: false },
        { question_text: 'Is this trip for a special occasion? (birthday, anniversary, honeymoon, etc.)', question_type: 'text', required: false },
        { question_text: 'Anything the AI should avoid planning? (e.g. crowded spots, clubs, spicy food)', question_type: 'text', required: false },
      ];

      await questionnaireService.createQuestionnaire({
        trip_id: tripId,
        title: 'Trip Preferences',
        description: 'Help us create the perfect itinerary by answering these questions',
        questions: defaultQuestions as any,
      });
      
      toast.success('Questionnaire created! Share it with participants.');
      logger.success('Default questionnaire created', { component: 'TripDetailPage', tripId });
    } catch (error: any) {
      logger.error('Failed to create questionnaire', { component: 'TripDetailPage' }, error);
      // Don&apos;t show error toast, it&apos;s not critical
    }
  }, [tripId]);

  // Auto-create questionnaire for new trips (only if none exist yet).
  useEffect(() => {
    if (!isNewTrip || !tripId || questionnaireAttempted.current === tripId) return;
    questionnaireAttempted.current = tripId;
    void questionnaireService.getTripQuestionnaires(tripId).then((existing) => {
      if (existing.length === 0) void createDefaultQuestionnaire();
    }).catch(() => createDefaultQuestionnaire());
  }, [createDefaultQuestionnaire, isNewTrip, tripId]);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tripService.deleteTrip(id),
    onSuccess: () => {
      queryClient.setQueryData<Trip[]>(['trips'], (old) => old?.filter((t) => t.id !== tripId));
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Trip deleted successfully');
      logger.success('Trip deleted', { component: 'TripDetailPage', tripId });
      router.push('/trips');
    },
    onError: (error: ApiError) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to delete trip';
      toast.error(errorMessage);
      logger.error('Trip deletion failed', { component: 'TripDetailPage', tripId }, error);
    },
  });

  const handleDelete = () => {
    if (!deleteConfirming) {
      setDeleteConfirming(true);
      return;
    }
    logger.userAction('Delete trip', 'Trip detail delete button', { component: 'TripDetailPage', tripId });
    deleteMutation.mutate(tripId);
  };

  const handleGenerateShareLink = async () => {
    try {
      const shareData = await tripService.generateShareLink(tripId);
      queryClient.invalidateQueries({ queryKey: ['trip', tripId] });
      toast.success('Share link generated!');
      return shareData;
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to generate share link');
      throw error;
    }
  };

  const handleUpdateShareSettings = async (settings: any) => {
    try {
      await tripService.updateShareSettings(tripId, settings);
      queryClient.invalidateQueries({ queryKey: ['trip', tripId] });
      toast.success('Share settings updated');
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to update settings');
      throw error;
    }
  };

  const handleRevokeShareLink = async () => {
    try {
      await tripService.revokeShareLink(tripId);
      queryClient.invalidateQueries({ queryKey: ['trip', tripId] });
      toast.success('Share link revoked');
      setShareDialogOpen(false);
    } catch (error: any) {
      toast.error(error.response?.data?.detail || 'Failed to revoke link');
      throw error;
    }
  };

  const duplicateMutation = useMutation({
    mutationFn: () => tripService.duplicateTrip(tripId),
    onSuccess: (copy) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Trip duplicated!');
      router.push(`/trips/${copy.id}`);
    },
    onError: (error: ApiError) => toast.error(error.response?.data?.detail || 'Failed to duplicate trip'),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="relative w-10 h-10">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-100 border-t-ink"></div>
        </div>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-semibold text-neutral-900 mb-2">Trip Not Found</h2>
        <p className="text-neutral-500 mb-6">The trip you&apos;re looking for doesn&apos;t exist.</p>
        <Link href="/trips" className="inline-flex items-center gap-2 bg-white text-neutral-900 border border-neutral-200 px-6 py-3 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors">
          ← Back to Trips
        </Link>
      </div>
    );
  }

  const TRIP_STATUS_LABELS: Record<string, string> = {
    draft:                'Draft',
    collecting_responses: 'Collecting responses',
    generating_itinerary: 'Generating itinerary',
    completed:            'Completed',
    cancelled:            'Cancelled',
    planning:             'Planning',
    confirmed:            'Confirmed',
  };
  const tripStatusLabel = TRIP_STATUS_LABELS[trip.status] ?? trip.status;

  // Determine if the current logged-in user is the trip owner
  const storedUser = authService.getStoredUser();
  const isOwner = storedUser?.email?.toLowerCase() === trip.owner_email?.toLowerCase();

  return (
    <div className="space-y-8 animate-fade-in">

      {/* Hero: the destination is the page's one bold moment. */}
      <section className="relative isolate overflow-hidden rounded-[28px] bg-forest text-white shadow-[0_30px_60px_-30px_rgba(11,46,40,0.55)]">
        <DynamicImage
          title={trip.destinations?.[0] || trip.destination || trip.name}
          destination=""
          size="800x500"
          className="absolute inset-0 -z-10 h-full w-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest via-forest/45 to-forest/10" />

        <div className="flex min-h-[22rem] flex-col justify-between gap-10 p-6 md:min-h-[26rem] md:p-9">
          <div className="flex items-start justify-between gap-3">
            <Link href="/trips" aria-label="Back to trips" className="rounded-full border border-white/25 bg-white/10 p-2 backdrop-blur-md transition-colors hover:bg-white/20">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 backdrop-blur-md">{tripStatusLabel}</span>
              <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${isOwner ? 'bg-brass text-white' : 'border border-white/25 bg-white/10 backdrop-blur-md'}`}>
                {isOwner ? <><Crown className="h-3 w-3" /> Owner</> : <><Users className="h-3 w-3" /> Member</>}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-sm capitalize text-white/75">{trip.destinations?.[0] || trip.destination}</p>
              <h1 className="mt-1 font-serif text-5xl leading-[1.02] first-letter:uppercase md:text-7xl">{trip.name}</h1>
              {(() => {
                const cd = getCountdownInfo(trip.start_date, trip.end_date);
                return (
                  <p className="figures mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/80">
                    <span className="whitespace-nowrap">{format(parseISO(trip.start_date), 'EEE d MMM')} to {format(parseISO(trip.end_date), 'EEE d MMM yyyy')}</span>
                    <span className="whitespace-nowrap">{tripLength(trip.start_date, trip.end_date)} days</span>
                    {cd && (
                      <span className="whitespace-nowrap text-white">{cd.days != null ? `Departs in ${cd.days} ${cd.days === 1 ? 'day' : 'days'}` : cd.label}</span>
                    )}
                  </p>
                );
              })()}
            </div>

            {isOwner && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    const newIsPublic = !trip.is_public;
                    const action = newIsPublic ? 'publish this itinerary to the public Explore feed' : 'remove this itinerary from the public Explore feed';
                    const detail = newIsPublic
                      ? `“${trip.name}”, its itinerary, destination, description, and budget will be visible to everyone.`
                      : 'People will no longer find this itinerary in Explore.';
                    if (!window.confirm(`Are you sure you want to ${action}? ${detail}`)) return;
                    toast.promise(
                      tripService.updateTrip(tripId, { is_public: newIsPublic }),
                      {
                        loading: newIsPublic ? 'Publishing to Explore...' : 'Making trip private...',
                        success: () => {
                          queryClient.invalidateQueries({ queryKey: ['trip', tripId] });
                          return newIsPublic ? 'Trip published to Explore!' : 'Trip is now private.';
                        },
                        error: (err) => err.response?.data?.detail || 'Failed to update visibility',
                      }
                    );
                  }}
                  className="inline-flex items-center rounded-full p-2.5 transition-colors border border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/20"
                  title={trip.is_public ? 'Public on Explore page' : 'Not listed on Explore'}
                  aria-label={trip.is_public ? 'Remove from Explore' : 'Publish to Explore'}
                >
                  {trip.is_public ? <Globe className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                </button>
                <button
                  onClick={() => setShareDialogOpen(true)}
                  className="inline-flex items-center gap-2 px-3 md:px-4 py-2 rounded-full text-sm font-medium transition-colors border border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/20"
                  title="Share"
                >
                  <Share2 className="w-4 h-4" />
                  <span className="hidden md:inline">Share</span>
                </button>
                <button
                  onClick={() => router.push(`/trips/${tripId}/edit`)}
                  className="inline-flex items-center gap-2 px-3 md:px-4 py-2 rounded-full text-sm font-medium transition-colors bg-white text-ink hover:bg-white/90"
                  title="Edit"
                >
                  <Edit className="w-4 h-4" />
                  <span className="hidden md:inline">Edit</span>
                </button>
                <button
                  onClick={() => duplicateMutation.mutate()}
                  disabled={duplicateMutation.isPending}
                  className="hidden md:inline-flex items-center rounded-full p-2.5 transition-colors disabled:opacity-50 border border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/20"
                  title="Duplicate"
                  aria-label="Duplicate trip"
                >
                  {duplicateMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleteMutation.isPending}
                  className={`inline-flex items-center gap-2 rounded-full text-sm font-medium transition-colors disabled:opacity-50 ${deleteConfirming || deleteMutation.isPending ? 'px-4 py-2' : 'p-2.5'} ${
                    deleteConfirming
                      ? 'bg-red-600 text-white border border-red-600 hover:bg-red-700'
                      : 'border border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/20 hover:!bg-red-600 hover:!border-red-600'
                  }`}
                  title={deleteConfirming ? 'Click again to confirm deletion' : 'Delete trip'}
                >
                  <Trash2 className="w-4 h-4" />
                  {(deleteConfirming || deleteMutation.isPending) && <span>{deleteMutation.isPending ? 'Deleting…' : 'Delete trip?'}</span>}
                </button>
                {deleteConfirming && (
                  <button
                    onClick={() => setDeleteConfirming(false)}
                    className="text-xs text-white/80 hover:text-white transition-colors px-1"
                  >
                    Cancel
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <TripSectionNav tripId={tripId} />

      {/* Trip Details */}
      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-3 gap-6">
        {/* Main Info */}
        <div className="md:col-span-2 space-y-6">
          {trip.description && (
            <p className="max-w-2xl font-serif text-2xl leading-snug text-neutral-800 first-letter:uppercase">{trip.description}</p>
          )}

          {/* The plan, day by day */}
          <section className="rounded-3xl border border-line bg-white p-7">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-lg font-semibold text-neutral-900">The plan</h2>
              {latestItinerary && (
                <span className="text-xs text-neutral-500">
                  Version {latestItinerary.version}, made {format(parseTimestamp(latestItinerary.created_at), 'd MMM')}
                </span>
              )}
            </div>

            {!latestItinerary ? (
              <div className="py-12 text-center">
                <p className="font-serif text-2xl text-neutral-900">No plan yet</p>
                <p className="mx-auto mt-2 max-w-sm text-sm text-neutral-500">
                  WandrAI writes a day-by-day plan from your dates, the group&rsquo;s answers and any poll winners.
                </p>
                <Link
                  href={`/trips/${tripId}/itinerary`}
                  className="mt-6 inline-flex items-center gap-2 rounded-full bg-signal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-signal-hover"
                >
                  <Sparkles className="h-4 w-4" />
                  Generate the plan
                </Link>
              </div>
            ) : (
              <>
                <ol className="mt-5 divide-y divide-line">
                  {latestItinerary.daily_schedule.slice(0, 5).map((day) => {
                    const title = (day as { title?: string }).title ?? day.theme;
                    return (
                      <li key={day.day}>
                        <Link href={`/trips/${tripId}/itinerary`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 py-4 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto]">
                          <span className="figures col-span-2 text-sm text-neutral-500 sm:col-span-1">{format(parseISO(day.date), 'EEE d MMM')}</span>
                          <span className="min-w-0">
                            <span className="block font-serif text-xl leading-snug text-neutral-900 group-hover:text-signal sm:truncate">{title || `Day ${day.day}`}</span>
                            {day.activities?.[0] && (
                              <span className="mt-0.5 block text-sm text-neutral-500 sm:truncate">
                                Starts with {day.activities[0].activity}
                                {(day.restaurants?.length ?? 0) > 0 && `, ${day.restaurants!.length} meals planned`}
                              </span>
                            )}
                          </span>
                          {day.estimatedBudget ? (
                            <span className="figures text-sm text-neutral-500">
                              ~{formatCurrency(Number(day.estimatedBudget), expenseSummary?.currency || storedUser?.currency_preference || 'USD')}
                            </span>
                          ) : <span />}
                        </Link>
                      </li>
                    );
                  })}
                </ol>
                <Link
                  href={`/trips/${tripId}/itinerary`}
                  className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-signal hover:text-signal-hover"
                >
                  {latestItinerary.daily_schedule.length > 5
                    ? `See all ${latestItinerary.daily_schedule.length} days`
                    : 'Open the full itinerary'}
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </section>

          {/* Activity */}
          {(() => {
            type FeedItem = { key: string; icon: React.ReactNode; text: string; ts: Date };
            const feed: FeedItem[] = [];

            feed.push({ key: 'trip-created', icon: <MapPin className="w-3.5 h-3.5 text-neutral-500" />, text: 'Trip created', ts: parseTimestamp(trip.created_at) });

            rawParticipants
              .filter((p) => p.status === 'accepted' && p.role !== 'owner')
              .forEach((p) => {
                feed.push({
                  key: `joined-${p.id}`,
                  icon: <Users className="w-3.5 h-3.5 text-blue-600" />,
                  text: `${p.name} joined`,
                  ts: parseTimestamp(p.joined_at ?? p.created_at),
                });
              });

            itineraries.forEach((it) => {
              feed.push({
                key: `itinerary-${it.id}`,
                icon: <Sparkles className="w-3.5 h-3.5 text-violet-600" />,
                text: `Itinerary v${it.version} generated`,
                ts: parseTimestamp(it.created_at),
              });
            });

            feed.sort((a, b) => b.ts.getTime() - a.ts.getTime());
            const recent = feed.slice(0, 6);

            return (
              <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-7">
                <h3 className="text-lg font-semibold text-neutral-900 mb-5">Activity</h3>
                <div className="space-y-1">
                  {recent.map((item, idx) => (
                    <div key={item.key} className={`flex items-start gap-3 py-3 ${idx < recent.length - 1 ? 'border-b border-neutral-50' : ''}`}>
                      <div className="w-8 h-8 rounded-xl bg-fog border border-neutral-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                        {item.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-neutral-900">{item.text}</p>
                        <p className="text-xs text-neutral-600 mt-0.5">
                          {formatDistanceToNow(item.ts, { addSuffix: true })}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Questionnaire Status */}
          <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] overflow-hidden">
            <div className="p-6 border-b border-neutral-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <MessageSquareDot className="w-4 h-4 text-neutral-500" />
                <h3 className="text-base font-semibold text-neutral-900">Questionnaire</h3>
              </div>
              {questionnaireResponses.length > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-white text-neutral-900 border border-neutral-200">
                  <CheckCircle2 className="w-3 h-3" /> Done
                </span>
              )}
            </div>

            {!firstQuestionnaire ? (
              <div className="p-7 text-center">
                <div className="w-12 h-12 rounded-2xl bg-fog border border-neutral-100 flex items-center justify-center mx-auto mb-4">
                  <ClipboardList className="w-5 h-5 text-ink" />
                </div>
                <p className="text-xs text-neutral-500 mb-3">No questionnaire found for this trip.</p>
                <Link
                  href={`/trips/${tripId}/questionnaires`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900 transition-colors"
                >
                  Create one <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : questionnaireResponses.length === 0 ? (
              <div className="p-5">
                <p className="text-sm font-medium text-neutral-900 truncate mb-1">{firstQuestionnaire.title}</p>
                <p className="text-xs text-neutral-500 mb-4">
                  {firstQuestionnaire.questions.length} question{firstQuestionnaire.questions.length !== 1 ? 's' : ''} &nbsp;&middot;&nbsp; No responses yet
                </p>
                <div className="flex items-center justify-between p-3 rounded-xl bg-white border border-neutral-200">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-neutral-500"></div>
                    <span className="text-xs text-neutral-500">Awaiting responses</span>
                  </div>
                  <Link
                    href={`/trips/${tripId}/questionnaires`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600 hover:text-neutral-900 transition-colors"
                  >
                    Answer <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="p-5 space-y-4">
                <p className="text-xs text-neutral-500">
                  {firstQuestionnaire.questions.length} question{firstQuestionnaire.questions.length !== 1 ? 's' : ''} answered
                </p>

                <button
                  onClick={() => setShowAnswers((v) => !v)}
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-white border border-neutral-200 hover:border-neutral-600 transition-colors group"
                >
                  <span className="text-xs font-medium text-neutral-600 group-hover:text-neutral-900 transition-colors">
                    {showAnswers ? 'Hide answers' : 'View answers'}
                  </span>
                  {showAnswers
                    ? <ChevronUp className="w-3.5 h-3.5 text-neutral-500" />
                    : <ChevronDown className="w-3.5 h-3.5 text-neutral-500" />}
                </button>

                {showAnswers && (
                  <div className="space-y-3">
                    {firstQuestionnaire.questions.map((q, idx) => {
                      const savedAnswers = questionnaireResponses[0]?.answers;
                      const answer = savedAnswers?.[q.id || String(idx)]
                        ?? savedAnswers?.[String(idx)]
                        ?? savedAnswers?.[q.id]
                        ?? null;
                      return (
                        <div key={q.id || idx} className="space-y-1">
                          <p className="text-xs text-neutral-500 leading-snug">{q.question_text}</p>
                          <p className="text-xs font-medium text-neutral-900 bg-white rounded-lg px-3 py-2">
                            {answer !== null && answer !== undefined ? String(answer) : <span className="text-neutral-600 italic">Not answered</span>}
                          </p>
                        </div>
                      );
                    })}
                    <Link
                      href={`/trips/${tripId}/questionnaires`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-900 transition-colors pt-1"
                    >
                      Edit answers <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Participants */}
          <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-7">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-900">Participants</h2>
              <Link
                href={`/trips/${tripId}/participants`}
                className="text-sm font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
              >
                {isOwner ? 'Manage' : 'View all'}
              </Link>
            </div>
            {participants.length === 0 ? (
              <div className="text-center py-8">
                <div className="w-12 h-12 rounded-2xl bg-fog border border-neutral-100 flex items-center justify-center mx-auto mb-4">
                  <Users className="w-5 h-5 text-ink" />
                </div>
                <p className="text-sm text-neutral-500 mb-3">No participants yet</p>
                {isOwner && (
                  <Link
                    href={`/trips/${tripId}/participants`}
                    className="text-xs font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
                  >
                    Invite someone →
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                {participants.slice(0, 5).map((p) => {
                  const initials = p.name.split(' ').map((n: string) => n[0] ?? '').join('').slice(0, 2).toUpperCase();
                  const roleColor = p.role === 'owner' ? 'text-amber-600' : p.role === 'admin' ? 'text-signal' : 'text-neutral-500';
                  return (
                    <div key={p.id} className="flex items-center gap-3 py-2">
                      <div className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center text-xs font-medium text-neutral-900 flex-shrink-0">
                        {initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-neutral-900 truncate">{p.name}</p>
                        <p className="text-xs text-neutral-500 truncate">{p.email}</p>
                      </div>
                      <span className={`text-xs ${roleColor} flex-shrink-0`}>{p.role}</span>
                    </div>
                  );
                })}
                {participants.length > 5 && (
                  <Link
                    href={`/trips/${tripId}/participants`}
                    className="block text-center text-xs text-neutral-500 hover:text-neutral-900 pt-2 transition-colors"
                  >
                    +{participants.length - 5} more
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Budget Summary */}
          {expenseSummary && trip.budget && (() => {
            const used = expenseSummary.budget_utilization_percent ?? 0;
            const over = !!expenseSummary.over_budget;
            const remaining = expenseSummary.budget_remaining ?? trip.budget - expenseSummary.total_expenses;
            return (
              <section className="rounded-3xl border border-line bg-white p-7">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-lg font-semibold text-neutral-900">Budget</h3>
                  <Link href={`/trips/${tripId}/expenses`} className="text-sm font-medium text-signal hover:text-signal-hover">
                    Expenses
                  </Link>
                </div>
                <p className={`figures mt-5 font-serif text-4xl ${over ? 'text-red-700' : 'text-neutral-900'}`}>
                  {formatCurrency(Math.abs(remaining), expenseSummary.currency)}
                </p>
                <p className="mt-1 text-sm text-neutral-500">{over ? 'over budget' : 'left to spend'}</p>
                <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-fog">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${over ? 'bg-red-600' : used >= 80 ? 'bg-brass' : 'bg-signal'}`}
                    style={{ width: `${Math.min(used, 100)}%` }}
                  />
                </div>
                <p className="figures mt-2 text-xs text-neutral-500">
                  {formatCurrency(expenseSummary.total_expenses, expenseSummary.currency)} spent of {formatCurrency(trip.budget, expenseSummary.currency)}
                </p>
              </section>
            );
          })()}

          {/* Weather Forecast */}
          <WeatherWidget tripId={tripId} />
        </div>
      </div>

      {/* Share Dialog */}
      <ShareDialog
        open={shareDialogOpen}
        onOpenChange={setShareDialogOpen}
        tripId={tripId}
        tripName={trip.name}
        shareData={trip.share_token ? {
          share_token: trip.share_token || '',
          share_url: `${typeof window !== 'undefined' ? window.location.origin : ''}/shared/${trip.share_token}`,
          is_active: true,
          share_settings: {
            allow_viewing: trip.share_settings?.allow_viewing ?? true,
            allow_downloading: trip.share_settings?.allow_downloading ?? false,
            requires_password: trip.share_settings?.requires_password ?? false,
            password: trip.share_settings?.password
          }
        } : null}
        onGenerateLink={handleGenerateShareLink}
        onUpdateSettings={handleUpdateShareSettings}
        onRevokeLink={handleRevokeShareLink}
      />
    </div>
  );
}
