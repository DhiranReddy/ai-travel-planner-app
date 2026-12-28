'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams, useSearchParams, usePathname } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tripService, type Trip } from '@/lib/trip-service';
import { questionnaireService } from '@/lib/questionnaire-service';
import { useQuestionnaireStatus } from '@/lib/use-questionnaire-status';
import { itineraryService } from '@/lib/itinerary-service';
import { participantService } from '@/lib/participant-service';
import { expenseService } from '@/lib/expense-service';
import { formatCurrency } from '@/lib/currency';
import { logger } from '@/lib/logger';
import { authService } from '@/lib/auth-service';
import { tripBadgeLabel } from '@/lib/trip-status';
import { toast } from 'sonner';
import Link from 'next/link';
import { differenceInCalendarDays, format, formatDistanceToNow, parseISO } from 'date-fns';

interface ApiError {
  response?: { data?: { detail?: string } };
  message?: string;
}
import ShareDialog from './components/ShareDialog';
import { Modal } from '@/components/ui/modal';
import { useConfirm } from '@/components/ui/confirm-dialog';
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
  MoreHorizontal,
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
  if (daysUntil <= 0) return { days: null, label: 'In progress', sub: `${tripLen} day trip`, kind: 'active' as const };
  if (daysUntil === 1) return { days: 1, label: 'day until departure', sub: 'Tomorrow!', kind: 'urgent' as const };
  return { days: daysUntil, label: daysUntil === 1 ? 'day until departure' : 'days until departure', sub: `${tripLen} day trip`, kind: daysUntil <= 7 ? 'urgent' as const : 'normal' as const };
}

export default function TripDetailPage() {
  const router = useRouter();
  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;
  const [showAnswers, setShowAnswers] = useState(false);
  const [shareOpenState, setShareOpenState] = useState(false);
  // The itinerary page's Share button lands here with ?share=1, so every page shares the same way.
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const shareRequested = searchParams?.get('share') === '1';
  const shareDialogOpen = shareOpenState || shareRequested;
  const setShareDialogOpen = (open: boolean) => {
    setShareOpenState(open);
    if (!open && shareRequested) router.replace(pathname, { scroll: false });
  };
  const askConfirm = useConfirm();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [deleteTyped, setDeleteTyped] = useState('');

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
  // Same rule as the itinerary page: a plan is generated only from answered questionnaires.
  const questionnaireStatus = useQuestionnaireStatus(tripId);
  const needsAnswers = !questionnaireStatus.isLoading && !questionnaireStatus.answered;

  // Fetch itineraries for this trip — show latest version on dashboard
  const { data: itineraries = [], isPending: itinerariesLoading } = useQuery({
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

  // Everyone on the trip, owner first; the current user is marked "You".
  const currentUserEmail = (authService.getStoredUser()?.email ?? '').toLowerCase();
  const participants = [...rawParticipants].sort(
    (a, b) => Number(b.role === 'owner') - Number(a.role === 'owner')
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


  const deleteMutation = useMutation({
    mutationFn: (id: string) => tripService.deleteTrip(id),
    onSuccess: () => {
      queryClient.setQueryData<Trip[]>(['trips'], (old) => old?.filter((t) => t.id !== tripId));
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Trip deleted');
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
    logger.userAction('Delete trip', 'Trip detail delete button', { component: 'TripDetailPage', tripId });
    deleteMutation.mutate(tripId);
  };

  const handleGenerateShareLink = async () => {
    try {
      const shareData = await tripService.generateShareLink(tripId);
      queryClient.invalidateQueries({ queryKey: ['trip', tripId] });
      toast.success('Share link created');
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
      toast.success('Trip duplicated');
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
        <h2 className="text-2xl font-semibold text-neutral-900 mb-2">Trip not found</h2>
        <p className="text-neutral-500 mb-6">The trip you&apos;re looking for doesn&apos;t exist.</p>
        <Link href="/trips" className="inline-flex items-center gap-2 bg-white text-neutral-900 border border-neutral-200 px-6 py-3 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors">
          ← Back to Trips
        </Link>
      </div>
    );
  }

  const statusText = tripBadgeLabel(trip);

  // Determine if the current logged-in user is the trip owner
  const storedUser = authService.getStoredUser();
  const isOwner = storedUser?.email?.toLowerCase() === trip.owner_email?.toLowerCase();

  const togglePublic = async () => {
    const newIsPublic = !trip.is_public;
    const ok = await askConfirm(newIsPublic
      ? {
          title: 'Publish to Explore?',
          description: `Anyone using WandrAI will see “${trip.name}”: its day-by-day plan, destination, description and budget. Expenses, files, photos and people stay private.`,
          confirmLabel: 'Publish',
        }
      : {
          title: 'Remove from Explore?',
          description: 'People will no longer find this itinerary in Explore. Copies others already made stay with them.',
          confirmLabel: 'Remove from Explore',
        });
    if (!ok) return;
    toast.promise(
      tripService.updateTrip(tripId, { is_public: newIsPublic }),
      {
        loading: newIsPublic ? 'Publishing to Explore…' : 'Removing from Explore…',
        success: () => {
          queryClient.invalidateQueries({ queryKey: ['trip', tripId] });
          return newIsPublic ? 'Published to Explore' : 'Removed from Explore';
        },
        error: (err) => err.response?.data?.detail || "Couldn't change that. Try again.",
      }
    );
  };

  return (
    <div className="space-y-5 animate-fade-in md:space-y-8">

      {/* Hero: the destination is the page's one bold moment. */}
      <section className="relative isolate overflow-hidden rounded-[24px] bg-forest text-white shadow-[0_14px_30px_-14px_rgba(17,17,17,0.45)] sm:rounded-[28px] md:shadow-[0_30px_60px_-30px_rgba(11,46,40,0.55)]">
        <DynamicImage
          title={trip.destinations?.[0] || trip.destination || trip.name}
          destination=""
          size="800x500"
          className="absolute inset-0 -z-10 h-full w-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/25 to-black/0 md:from-forest md:via-forest/45 md:to-forest/10" />

        <div className="flex min-h-[11.5rem] flex-col justify-between gap-3 p-4 sm:min-h-[22rem] sm:gap-10 sm:p-6 md:min-h-[26rem] md:p-9">
          <div className="flex items-start justify-between gap-3 max-md:justify-end">
            <Link href="/trips" aria-label="Back to trips" className="hidden h-10 w-10 place-items-center rounded-full border border-white/25 bg-white/10 backdrop-blur-md transition-colors hover:bg-white/20 md:grid">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 backdrop-blur-md">{statusText}</span>
              <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${isOwner ? 'bg-brass text-white max-md:hidden' : 'border border-white/25 bg-white/10 backdrop-blur-md'}`}>
                {isOwner ? <><Crown className="h-3 w-3" /> Owner</> : <><Users className="h-3 w-3" /> Member</>}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-sm text-white/75">{trip.destinations?.[0] || trip.destination}</p>
              <h1 className={`mt-2 line-clamp-3 break-words font-serif leading-[1.04] ${trip.name.length > 32 ? 'text-[26px] sm:text-3xl md:text-5xl' : 'text-[32px] sm:text-5xl md:text-7xl'}`} title={trip.name}>{trip.name}</h1>
              {(() => {
                const cd = getCountdownInfo(trip.start_date, trip.end_date);
                return (
                  <p className="figures mt-2 flex flex-wrap gap-x-5 sm:mt-4 gap-y-1 text-sm text-white/80">
                    <span className="whitespace-nowrap">{format(parseISO(trip.start_date), 'EEE d MMM')} to {format(parseISO(trip.end_date), 'EEE d MMM yyyy')}</span>
                    <span className="whitespace-nowrap">{tripLength(trip.start_date, trip.end_date)} days</span>
                    {cd && (
                      <span className={`whitespace-nowrap text-white ${cd.days == null ? 'max-md:hidden' : ''}`}>{cd.days != null ? `Departs in ${cd.days} ${cd.days === 1 ? 'day' : 'days'}` : cd.label}</span>
                    )}
                  </p>
                );
              })()}
            </div>

            {isOwner && (
              <div className="hidden shrink-0 flex-nowrap items-center gap-2 md:flex">
                <button
                  onClick={togglePublic}
                  className={`inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors md:px-2.5 lg:px-4 ${trip.is_public ? 'bg-white text-ink hover:bg-white/90' : 'border border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/20'}`}
                  title={trip.is_public ? 'Listed on Explore' : 'Not listed on Explore'}
                  aria-label={trip.is_public ? 'Remove from Explore' : 'Publish to Explore'}
                >
                  <Globe className="w-4 h-4" />
                  <span className="md:hidden lg:inline">{trip.is_public ? 'On Explore' : 'Publish'}</span>
                </button>
                <button
                  onClick={() => setShareDialogOpen(true)}
                  className="inline-flex h-10 min-w-10 items-center justify-center gap-2 px-3.5 md:px-4 rounded-full text-sm font-medium transition-colors border border-white/25 bg-white/10 text-white backdrop-blur-md hover:bg-white/20"
                  title="Share"
                  aria-label="Share trip"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>
                <button
                  onClick={() => router.push(`/trips/${tripId}/edit`)}
                  className="inline-flex h-10 min-w-10 items-center justify-center gap-2 px-3.5 md:px-4 rounded-full text-sm font-medium transition-colors bg-white text-ink hover:bg-white/90"
                  title="Edit"
                  aria-label="Edit trip"
                >
                  <Edit className="w-4 h-4" />
                  <span>Edit</span>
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
                  type="button"
                  onClick={() => { setDeleteTyped(''); setDeleteOpen(true); }}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20"
                  title="Delete trip"
                  aria-label="Delete trip"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {isOwner && (
        <div className="-mx-5 -my-1.5 flex gap-2 overflow-x-auto px-5 py-1.5 no-scrollbar max-md:!mt-3 md:hidden">
          <button type="button" onClick={() => router.push(`/trips/${tripId}/edit`)} className="pill is-on">
            <Edit className="h-4 w-4" aria-hidden /> Edit
          </button>
          <button type="button" onClick={() => setShareDialogOpen(true)} className="pill">
            <Share2 className="h-4 w-4" aria-hidden /> Share
          </button>
          <button type="button" onClick={togglePublic} className="pill" aria-pressed={false}>
            <Globe className="h-4 w-4" aria-hidden /> {trip.is_public ? 'On Explore' : 'Publish'}
          </button>
          <button type="button" onClick={() => setMoreActionsOpen(true)} className="pill !px-3" aria-label="More trip actions" aria-haspopup="dialog">
            <MoreHorizontal className="h-4 w-4" aria-hidden />
          </button>
          <Modal open={moreActionsOpen} onClose={() => setMoreActionsOpen(false)} title="Trip actions" size="sm">
            <div className="space-y-1 px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button type="button" disabled={duplicateMutation.isPending} onClick={() => { setMoreActionsOpen(false); duplicateMutation.mutate(); }} className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left text-[15px] font-medium text-ink active:bg-fog disabled:opacity-50">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-fog text-forest"><Copy className="h-5 w-5" aria-hidden /></span> Duplicate trip
              </button>
              <button type="button" onClick={() => { setMoreActionsOpen(false); setDeleteTyped(''); setDeleteOpen(true); }} className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left text-[15px] font-medium text-red-600 active:bg-red-50">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-red-50"><Trash2 className="h-5 w-5" aria-hidden /></span> Delete trip
              </button>
            </div>
          </Modal>
        </div>
      )}

      <TripSectionNav tripId={tripId} />

      {/* Trip Details */}
      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-3 gap-6">
        {/* Main Info */}
        <div className="md:col-span-2 space-y-6">
          {trip.description && (
            <p className="max-w-2xl font-serif text-2xl leading-snug text-neutral-800 first-letter:uppercase max-md:!text-[16px] max-md:!font-normal max-md:!tracking-normal max-md:text-neutral-600">{trip.description}</p>
          )}

          {/* The plan, day by day */}
          <section className="surface p-5 md:p-7">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-lg font-semibold text-neutral-900">The plan</h2>
              {latestItinerary && (
                <span className="text-xs text-neutral-500">
                  Version {latestItinerary.version}, made {format(parseTimestamp(latestItinerary.created_at), 'd MMM')}
                </span>
              )}
            </div>

            {itinerariesLoading ? (
              <div className="space-y-5 py-2" role="status" aria-label="Loading the plan">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="animate-pulse space-y-2">
                    <div className="h-3 w-16 rounded bg-black/[0.06]" />
                    <div className="h-5 w-3/4 rounded bg-black/[0.08]" />
                    <div className="h-3 w-1/2 rounded bg-black/[0.06]" />
                  </div>
                ))}
              </div>
            ) : !latestItinerary ? (
              <div className="py-12 text-center">
                <p className="font-serif text-2xl text-neutral-900">No plan yet</p>
                <p className="mx-auto mt-2 max-w-sm text-sm text-neutral-500">
                  WandrAI writes a day-by-day plan from your dates, the group&rsquo;s answers and any poll winners.
                </p>
                {needsAnswers ? (
                  <>
                    <p className="mx-auto mt-4 max-w-sm text-sm text-neutral-600">
                      Answer the trip questionnaire first. It takes about two minutes.
                    </p>
                    <Link
                      href={`/trips/${tripId}/questionnaires`}
                      className="mt-4 inline-flex items-center gap-2 rounded-full bg-signal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-signal-hover"
                    >
                      <ClipboardList className="h-4 w-4" aria-hidden />
                      {questionnaireStatus.hasQuestionnaire ? 'Answer the questionnaire' : 'Set up the questionnaire'}
                    </Link>
                  </>
                ) : (
                  <Link
                    href={`/trips/${tripId}/itinerary`}
                    className="mt-6 inline-flex items-center gap-2 rounded-full bg-signal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-signal-hover"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden />
                    Generate the plan
                  </Link>
                )}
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
                                {(day.restaurants?.length ?? 0) > 0 && `, ${day.restaurants!.length === 1 ? '1 meal' : `${day.restaurants!.length} meals`} planned`}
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
                  className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-signal hover:text-signal-hover"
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
                  icon: <Users className="w-3.5 h-3.5 text-signal" />,
                  text: `${p.name} joined`,
                  ts: parseTimestamp(p.joined_at ?? p.created_at),
                });
              });

            itineraries.forEach((it) => {
              feed.push({
                key: `itinerary-${it.id}`,
                icon: <Sparkles className="w-3.5 h-3.5 text-signal" />,
                text: `Itinerary v${it.version} generated`,
                ts: parseTimestamp(it.created_at),
              });
            });

            feed.sort((a, b) => b.ts.getTime() - a.ts.getTime());
            const recent = feed.slice(0, 6);

            return (
              <div className="surface p-5 md:p-7">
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
          <div className="surface overflow-hidden">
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
          <div className="surface p-5 md:p-7">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-900">Participants</h2>
              <Link
                href={`/trips/${tripId}/participants`}
                className="-my-3 inline-flex min-h-11 items-center text-sm font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
              >
                {isOwner ? 'Manage' : 'View all'}
              </Link>
            </div>
            {participants.length <= 1 && isOwner && (
              <p className="mb-2 text-sm text-neutral-500">Just you so far. Invite people to plan together.</p>
            )}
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
                  const isMe = p.email.toLowerCase() === currentUserEmail;
                  const roleLabel = p.role === 'owner' ? 'Owner' : p.role === 'admin' ? 'Admin' : p.status === 'invited' ? 'Invited' : 'Member';
                  return (
                    <div key={p.id} className="flex items-center gap-3 py-2">
                      <div className="w-8 h-8 rounded-full bg-neutral-100 flex items-center justify-center text-xs font-medium text-neutral-900 flex-shrink-0">
                        {initials}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-neutral-900 truncate">{p.name}{isMe && <span className="text-neutral-500"> (you)</span>}</p>
                        <p className="text-xs text-neutral-500 truncate">{p.email}</p>
                      </div>
                      <span className={`flex-shrink-0 text-xs ${p.role === 'owner' ? 'text-brass' : 'text-neutral-500'}`}>{roleLabel}</span>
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
              <section className="surface p-5 md:p-7">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-lg font-semibold text-neutral-900">Budget</h3>
                  <Link href={`/trips/${tripId}/expenses`} className="-my-3 inline-flex min-h-11 items-center text-sm font-medium text-signal hover:text-signal-hover">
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

      <Modal
        open={deleteOpen}
        onClose={() => !deleteMutation.isPending && setDeleteOpen(false)}
        title="Delete this trip?"
        size="sm"
        description={<>This removes the plan, expenses, photos, files and everyone&apos;s answers for <strong className="font-medium text-neutral-900">{trip.name}</strong>. It can&apos;t be undone.</>}
        footer={
          <>
            <button type="button" onClick={() => setDeleteOpen(false)} disabled={deleteMutation.isPending} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-fog">
              Keep trip
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleteTyped.trim() !== trip.name.trim() || deleteMutation.isPending}
              className="rounded-full bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete trip'}
            </button>
          </>
        }
      >
        <label htmlFor="confirm-trip-name" className="block text-sm text-neutral-700">
          Type the trip name to confirm
        </label>
        <input
          id="confirm-trip-name"
          value={deleteTyped}
          onChange={(e) => setDeleteTyped(e.target.value)}
          autoComplete="off"
          placeholder={trip.name}
          className="mt-2 w-full rounded-xl border border-line px-3 py-2.5 text-sm placeholder:text-neutral-400 focus:border-ink focus:outline-none focus:ring-2 focus:ring-signal/15"
        />
      </Modal>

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
