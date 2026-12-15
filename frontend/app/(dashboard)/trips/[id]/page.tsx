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
import {
  ArrowLeft,
  MapPin,
  Calendar,
  DollarSign,
  Users,
  Edit,
  Trash2,
  CheckCircle,
  CheckCircle2,
  Clock,
  XCircle,
  Sparkles,
  FileText,
  ClipboardList,
  Compass,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  MessageSquareDot,
  MapPinned,
  UtensilsCrossed,
  Timer,
  Copy,
  Loader2,
  Crown,
  Activity,
  Image as ImageIcon,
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

  const getStatusIcon = () => {
    switch (trip.status) {
      case 'confirmed':
        return <CheckCircle className="w-4 h-4 text-neutral-900" />;
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-neutral-500" />;
      case 'cancelled':
        return <XCircle className="w-4 h-4 text-neutral-500" />;
      case 'collecting_responses':
        return <Clock className="w-4 h-4 text-blue-600" />;
      case 'generating_itinerary':
        return <Clock className="w-4 h-4 text-violet-600" />;
      default:
        return <Clock className="w-4 h-4 text-neutral-500" />;
    }
  };

  const getStatusColor = () => {
    switch (trip.status) {
      case 'confirmed':
        return 'bg-white text-neutral-900 border border-neutral-200 border-white';
      case 'completed':
        return 'bg-transparent text-neutral-500 border-neutral-200';
      case 'cancelled':
        return 'bg-transparent text-neutral-500 border-neutral-200';
      case 'collecting_responses':
        return 'bg-blue-500/10 text-blue-600 border-blue-500/20';
      case 'generating_itinerary':
        return 'bg-violet-500/10 text-violet-600 border-violet-500/20';
      default:
        return 'bg-transparent text-neutral-500 border-neutral-200';
    }
  };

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

      {/* Hero Banner */}
      <div className="relative h-52 md:h-64 rounded-3xl overflow-hidden -mt-2 shadow-md">
        <DynamicImage
          title={trip.destinations?.[0] || trip.destination || trip.name}
          destination=""
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
        <div className="absolute bottom-5 left-6">
          <p className="text-white/70 text-xs font-semibold uppercase tracking-widest mb-1">
            {trip.destinations?.[0] || trip.destination}
          </p>
          <h1 className="text-3xl font-bold text-white drop-shadow">{trip.name}</h1>
        </div>
        <Link href="/trips" className="absolute top-4 left-4 p-2 bg-black/30 hover:bg-black/50 backdrop-blur-sm rounded-xl transition-colors">
          <ArrowLeft className="w-5 h-5 text-white" />
        </Link>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div>
            <div className="flex items-center gap-2 mt-1">
              {getStatusIcon()}
              <span className={`px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor()}`}>
                {tripStatusLabel}
              </span>
              {isOwner ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/10 text-amber-600 border border-amber-500/20">
                  <Crown className="w-3 h-3" /> Owner
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-mint-soft text-signal border border-mint/30">
                  <Users className="w-3 h-3" /> Member
                </span>
              )}
            </div>
          </div>
        </div>

        {isOwner && (
          <div className="flex items-center gap-2 flex-shrink-0">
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
              className={`inline-flex items-center gap-1.5 px-3 md:px-4 py-2 rounded-full text-sm font-medium transition-all duration-300 border ${
                trip.is_public 
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300'
                  : 'bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100 hover:border-neutral-300'
              }`}
              title={trip.is_public ? 'Public on Explore page' : 'Not listed on Explore'}
            >
              {trip.is_public ? <Globe className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
              <span className="hidden md:inline">{trip.is_public ? 'Explore' : 'Private'}</span>
            </button>
            <button
              onClick={() => setShareDialogOpen(true)}
              className="inline-flex items-center gap-2 px-3 md:px-4 py-2 border border-neutral-200 text-neutral-700 rounded-full text-sm font-medium hover:bg-white hover:border-neutral-400 transition-colors"
              title="Share"
            >
              <Share2 className="w-4 h-4" />
              <span className="hidden md:inline">Share</span>
            </button>
            <button
              onClick={() => router.push(`/trips/${tripId}/edit`)}
              className="inline-flex items-center gap-2 px-3 md:px-4 py-2 border border-neutral-200 text-neutral-700 rounded-full text-sm font-medium hover:bg-white hover:border-neutral-400 transition-colors"
              title="Edit"
            >
              <Edit className="w-4 h-4" />
              <span className="hidden md:inline">Edit</span>
            </button>
            <button
              onClick={() => duplicateMutation.mutate()}
              disabled={duplicateMutation.isPending}
              className="hidden md:inline-flex items-center gap-2 px-4 py-2 border border-neutral-200 text-neutral-700 rounded-full text-sm font-medium hover:bg-white hover:border-neutral-400 transition-colors disabled:opacity-50"
              title="Duplicate"
            >
              {duplicateMutation.isPending
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Duplicating…</>
                : <><Copy className="w-4 h-4" /> Duplicate</>}
            </button>
            <button
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className={`inline-flex items-center gap-2 px-3 md:px-4 py-2 rounded-full text-sm font-medium transition-colors disabled:opacity-50 ${
                deleteConfirming
                  ? 'bg-red-600 text-white border border-red-600 hover:bg-red-700'
                  : 'border border-neutral-200 text-neutral-700 hover:bg-red-50 hover:border-red-300 hover:text-red-600'
              }`}
              title={deleteConfirming ? 'Click again to confirm deletion' : 'Delete trip'}
            >
              <Trash2 className="w-4 h-4" />
              <span className="hidden md:inline">
                {deleteMutation.isPending ? 'Deleting…' : deleteConfirming ? 'Confirm?' : 'Delete'}
              </span>
            </button>
            {deleteConfirming && (
              <button
                onClick={() => setDeleteConfirming(false)}
                className="text-xs text-neutral-500 hover:text-neutral-900 transition-colors px-1"
              >
                Cancel
              </button>
            )}
          </div>
        )}
      </div>

      {/* Countdown banner */}
      {(() => {
        const cd = getCountdownInfo(trip.start_date, trip.end_date);
        if (!cd) return null;
        const base = cd.kind === 'active' ? 'border-emerald-200 bg-emerald-50'
                   : cd.kind === 'urgent' ? 'border-amber-200 bg-amber-50'
                   : 'border-neutral-100 bg-white';
        const numColor = cd.kind === 'active' ? 'text-emerald-600'
                       : cd.kind === 'urgent' ? 'text-amber-600'
                       : 'text-neutral-900';
        return (
          <div className={`flex items-center gap-5 rounded-2xl border p-5 ${base}`}>
            <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
              cd.kind === 'active' ? 'bg-emerald-500/20' : cd.kind === 'urgent' ? 'bg-amber-500/20' : 'bg-white'
            }`}>
              <Timer className={`w-5 h-5 ${numColor}`} />
            </div>
            <div className="flex items-baseline gap-2">
              {cd.days != null && (
                <span className={`text-4xl font-bold tabular-nums leading-none ${numColor}`}>{cd.days}</span>
              )}
              <span className="text-sm font-medium text-neutral-600">{cd.label}</span>
            </div>
            <div className="ml-auto text-right">
              <p className="text-xs text-neutral-500">{cd.sub}</p>
              <p className="text-xs text-neutral-600 mt-0.5">
                {format(parseISO(trip.start_date), 'MMM d')} &rarr; {format(parseISO(trip.end_date), 'MMM d, yyyy')}
              </p>
            </div>
          </div>
        );
      })()}

      {/* Quick Access Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-4 w-full pb-6">
        {[
          { href: `/trips/${tripId}/itinerary`,       icon: Sparkles,     label: 'AI Itinerary',    sub: 'Day-by-day plans'    },
          { href: `/trips/${tripId}/timeline`,        icon: Calendar,     label: 'Timeline',        sub: 'Calendar overview'   },
          { href: `/trips/${tripId}/expenses`,        icon: DollarSign,   label: 'Expenses',        sub: 'Track & view analytics' },
          { href: `/trips/${tripId}/participants`,    icon: Users,        label: 'Participants',     sub: 'Manage members'      },
          { href: `/trips/${tripId}/voting`,          icon: Activity,     label: 'Group Voting',    sub: 'Vote & pick winners' },
          { href: `/trips/${tripId}/planning-tools`,  icon: Compass,      label: 'Planning Tools',  sub: 'Weather & maps'     },
          { href: `/trips/${tripId}/questionnaires`,  icon: ClipboardList,label: 'Questionnaires',  sub: 'Group preferences'   },
          { href: `/trips/${tripId}/photos`,          icon: ImageIcon,    label: 'Photos',          sub: 'Travel memories'     },
          { href: `/trips/${tripId}/files`,           icon: FileText,     label: 'Files',           sub: 'Docs & bookings'     },
        ].map(({ href, icon: Icon, label, sub }) => (
          <Link
            key={href}
            href={href}
            className="flex items-center bg-white border border-neutral-100 shadow-[0_4px_12px_rgba(0,0,0,0.02)] rounded-3xl p-4 transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_12px_24px_rgba(192,92,56,0.06)] hover:border-ink/20 group"
          >
            {/* Brand Accent Icon Container */}
            <div className="w-11 h-11 rounded-2xl bg-fog border border-neutral-100 flex items-center justify-center flex-shrink-0 group-hover:bg-signal transition-all duration-300">
              <Icon className="w-5 h-5 text-ink group-hover:text-white transition-colors duration-300" />
            </div>
            
            {/* Label & Description */}
            <div className="ml-3.5 min-w-0 flex-1">
              <p className="text-sm font-semibold text-neutral-900 leading-snug group-hover:text-ink transition-colors duration-300 truncate">
                {label}
              </p>
              <p className="text-[11px] text-neutral-500 leading-snug truncate mt-0.5">
                {sub}
              </p>
            </div>
          </Link>
        ))}
      </div>

      {/* Trip Details */}
      <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-3 gap-6">
        {/* Main Info */}
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-7">
            <h2 className="text-lg font-semibold text-neutral-900 mb-6">Trip Information</h2>
            <div className="space-y-6">
              <div className="flex items-start">
                <div className="w-10 h-10 rounded-2xl bg-fog border border-neutral-100 flex items-center justify-center mr-4 flex-shrink-0">
                  <MapPin className="w-4 h-4 text-ink" />
                </div>
                <div>
                  <p className="text-xs text-neutral-500 mb-1">Destination</p>
                  <p className="text-base font-medium text-neutral-900">{trip.destinations?.[0] || trip.destination || 'Unknown'}</p>
                </div>
              </div>
              <div className="flex items-start">
                <div className="w-10 h-10 rounded-2xl bg-fog border border-neutral-100 flex items-center justify-center mr-4 flex-shrink-0">
                  <Calendar className="w-4 h-4 text-ink" />
                </div>
                <div>
                  <p className="text-xs text-neutral-500 mb-1">Dates</p>
                  <p className="text-base font-medium text-neutral-900">
                    {format(parseISO(trip.start_date), 'MMM dd, yyyy')} -{' '}
                    {format(parseISO(trip.end_date), 'MMM dd, yyyy')}
                  </p>
                </div>
              </div>
              {trip.budget && (
                <div className="flex items-start">
                  <div className="w-10 h-10 rounded-2xl bg-fog border border-neutral-100 flex items-center justify-center mr-4 flex-shrink-0">
                    <DollarSign className="w-4 h-4 text-ink" />
                  </div>
                  <div>
                    <p className="text-xs text-neutral-500 mb-1">Budget</p>
                    <p className="text-base font-medium text-neutral-900">{formatCurrency(trip.budget, expenseSummary?.currency || storedUser?.currency_preference || 'USD')}</p>
                  </div>
                </div>
              )}
              {trip.description && (
                <div className="pt-5 border-t border-neutral-100">
                  <p className="text-xs text-neutral-500 mb-2">Description</p>
                  <p className="text-sm text-neutral-600">{trip.description}</p>
                </div>
              )}
            </div>
          </div>

          {/* Itinerary Preview */}
          <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-7">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-neutral-900">Itinerary</h2>
              <Link
                href={`/trips/${tripId}/itinerary`}
                className="text-sm font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
              >
                {latestItinerary ? 'View full plan' : 'Generate with AI'}
              </Link>
            </div>

            {!latestItinerary ? (
              <div className="text-center py-12">
                <div className="w-14 h-14 rounded-2xl bg-fog border border-neutral-100 flex items-center justify-center mx-auto mb-4">
                  <Calendar className="w-6 h-6 text-ink" />
                </div>
                <p className="text-sm font-medium text-neutral-900 mb-1">No itinerary yet</p>
                <p className="text-xs text-neutral-500 mb-4">Create a day-by-day plan for your trip</p>
                <p className="text-[11px] text-neutral-600 mb-4">
                  AI uses questionnaire responses and group voting winners when generating your plan.
                </p>
                <Link
                  href={`/trips/${tripId}/itinerary`}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-white text-neutral-900 border border-neutral-200 rounded-full text-xs font-medium hover:bg-neutral-200 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate with AI
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Version badge */}
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-neutral-500">
                    v{latestItinerary.version} &nbsp;&middot;&nbsp; {latestItinerary.daily_schedule.length} days
                    &nbsp;&middot;&nbsp; Generated {format(parseTimestamp(latestItinerary.created_at), 'MMM dd, yyyy')}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-emerald-600">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                  </span>
                </div>

                {/* Day-by-day preview rows */}
                {latestItinerary.daily_schedule.slice(0, 4).map((day) => (
                  <div
                    key={day.day}
                    className="flex items-start gap-3 p-3 rounded-xl bg-white/60 border border-neutral-100 hover:border-neutral-200 transition-colors"
                  >
                    {/* Day number pill */}
                    <div className="w-9 h-9 rounded-xl bg-white border border-neutral-200 flex-shrink-0 flex items-center justify-center">
                      <span className="text-xs font-semibold text-neutral-900">{day.day}</span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-neutral-900 truncate">
                          {day.theme ?? `Day ${day.day}`}
                        </p>
                        <p className="text-xs text-neutral-500 flex-shrink-0">
                          {format(parseISO(day.date), 'MMM dd')}
                        </p>
                      </div>

                      {/* First activity */}
                      {day.activities?.[0] && (
                        <p className="text-xs text-neutral-500 mt-1 truncate flex items-center gap-1">
                          <MapPinned className="w-3 h-3 flex-shrink-0 text-neutral-500" />
                          {day.activities[0].activity}
                        </p>
                      )}

                      {/* Restaurant count + attraction count badges */}
                      <div className="flex items-center gap-2 mt-1.5">
                        {(day.restaurants?.length ?? 0) > 0 && (
                          <span className="flex items-center gap-1 text-[10px] text-neutral-500">
                            <UtensilsCrossed className="w-3 h-3" />
                            {day.restaurants!.length} meals
                          </span>
                        )}
                        {(day.attractions?.length ?? 0) > 0 && (
                          <span className="flex items-center gap-1 text-[10px] text-neutral-500">
                            <MapPin className="w-3 h-3" />
                            {day.attractions!.length} attractions
                          </span>
                        )}
                        {day.estimatedBudget && (
                          <span className="flex items-center gap-1 text-[10px] text-neutral-500">
                            <DollarSign className="w-3 h-3" />
                            ~{formatCurrency(Number(day.estimatedBudget), expenseSummary?.currency || storedUser?.currency_preference || 'USD')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {/* Show overflow indicator if more than 4 days */}
                {latestItinerary.daily_schedule.length > 4 && (
                  <p className="text-xs text-neutral-500 text-center pt-1">
                    +{latestItinerary.daily_schedule.length - 4} more days
                  </p>
                )}

                <p className="text-[11px] text-neutral-600 text-center">
                  Future AI regenerations prioritize group voting winners.
                </p>

                <Link
                  href={`/trips/${tripId}/itinerary`}
                  className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-neutral-200 text-neutral-900 rounded-xl text-xs font-medium hover:bg-white transition-colors"
                >
                  View full itinerary <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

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

          {/* Quick Stats */}
          <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-7">
            <h3 className="text-lg font-semibold text-neutral-900 mb-4">Quick Stats</h3>
            <div className="space-y-1">
              <div className="flex justify-between items-center py-3 border-b border-neutral-100">
                <span className="text-sm text-neutral-500">Duration</span>
                <span className="text-sm font-medium text-neutral-900">
                  {tripLength(trip.start_date, trip.end_date)} days
                </span>
              </div>
              <div className="flex justify-between items-center py-3 border-b border-neutral-100">
                <span className="text-sm text-neutral-500">Created</span>
                <span className="text-sm font-medium text-neutral-900">
                  {format(parseTimestamp(trip.created_at), 'MMM dd, yyyy')}
                </span>
              </div>
              {trip.updated_at && trip.updated_at !== trip.created_at && (
                <div className="flex justify-between items-center py-3">
                  <span className="text-sm text-neutral-500">Last Updated</span>
                  <span className="text-sm font-medium text-neutral-900">
                    {format(parseTimestamp(trip.updated_at), 'MMM dd, yyyy')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Budget Summary */}
          {expenseSummary && trip.budget && (
            <div className="bg-white rounded-3xl border border-neutral-100 shadow-[0_4px_20px_rgba(0,0,0,0.03)] p-7">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-neutral-900">Budget</h3>
                <Link
                  href={`/trips/${tripId}/expenses`}
                  className="text-sm font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
                >
                  View all
                </Link>
              </div>
              
              <div className="space-y-4">
                {/* Budget Progress Bar */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-neutral-500">Spent</span>
                    <span className="text-xs text-neutral-500">
                      {formatCurrency(expenseSummary.total_expenses, expenseSummary.currency)} / {formatCurrency(trip.budget, expenseSummary.currency)}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-neutral-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        expenseSummary.over_budget 
                          ? 'bg-red-500' 
                          : (expenseSummary.budget_utilization_percent ?? 0) >= 80 
                            ? 'bg-amber-500' 
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(expenseSummary.budget_utilization_percent ?? 0, 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-neutral-500 mt-1">
                    {expenseSummary.budget_utilization_percent?.toFixed(1)}% used
                  </p>
                </div>

                {/* Status Alert */}
                {expenseSummary.over_budget && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200">
                    <p className="text-xs text-red-700 font-medium">Over budget by {formatCurrency(Math.abs(expenseSummary.budget_remaining ?? 0), expenseSummary.currency)}</p>
                  </div>
                )}
                {!expenseSummary.over_budget && (expenseSummary.budget_utilization_percent ?? 0) >= 80 && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200">
                    <p className="text-xs text-amber-700 font-medium">Approaching budget limit</p>
                  </div>
                )}
                {!expenseSummary.over_budget && (expenseSummary.budget_utilization_percent ?? 0) < 80 && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                    <p className="text-xs text-emerald-700 font-medium">{formatCurrency(expenseSummary.budget_remaining ?? 0, expenseSummary.currency)} remaining</p>
                  </div>
                )}
              </div>
            </div>
          )}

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
