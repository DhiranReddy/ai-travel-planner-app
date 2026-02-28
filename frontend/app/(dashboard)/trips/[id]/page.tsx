'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { questionnaireService } from '@/lib/questionnaire-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { format } from 'date-fns';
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
} from 'lucide-react';

export default function TripDetailPage() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;
  const isNewTrip = searchParams?.get('new') === 'true';
  const [questionnaireCreating, setQuestionnaireCreating] = useState(false);
  const [showAnswers, setShowAnswers] = useState(false);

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

  // Auto-create questionnaire for new trips (only if none exist yet)
  useEffect(() => {
    if (isNewTrip && tripId && !questionnaireCreating) {
      setQuestionnaireCreating(true);
      questionnaireService.getTripQuestionnaires(tripId).then((existing) => {
        if (existing.length === 0) {
          createDefaultQuestionnaire();
        }
      }).catch(() => {
        createDefaultQuestionnaire();
      });
    }
  }, [isNewTrip, tripId]);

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

  const createDefaultQuestionnaire = async () => {
    try {
      const defaultQuestions = [
        { question_text: 'What is your budget range per person?', question_type: 'multiple_choice', options: ['$500-1000', '$1000-2000', '$2000-5000', '$5000+'], required: true },
        { question_text: 'What type of accommodation do you prefer?', question_type: 'multiple_choice', options: ['Budget hostel', 'Mid-range hotel', 'Luxury hotel', 'Airbnb/Vacation rental'], required: true },
        { question_text: 'What is your preferred travel pace?', question_type: 'multiple_choice', options: ['Relaxed - lots of downtime', 'Moderate - balanced itinerary', 'Fast-paced - see everything'], required: true },
        { question_text: 'What activities interest you most?', question_type: 'multiple_choice', options: ['Cultural sites & museums', 'Adventure & outdoor activities', 'Food & dining experiences', 'Shopping & markets', 'Nightlife & entertainment', 'Beach & relaxation'], required: false },
        { question_text: 'Do you have any dietary restrictions?', question_type: 'text', required: false },
        { question_text: 'Any specific places or experiences you want to include?', question_type: 'text', required: false },
      ];

      await questionnaireService.createQuestionnaire({
        trip_id: tripId,
        title: 'Trip Preferences',
        description: 'Help us create the perfect itinerary by answering these questions',
        questions: defaultQuestions,
      });
      
      toast.success('Questionnaire created! Share it with participants.');
      logger.success('Default questionnaire created', { component: 'TripDetailPage', tripId });
    } catch (error: any) {
      logger.error('Failed to create questionnaire', { component: 'TripDetailPage' }, error);
      // Don't show error toast, it's not critical
    }
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tripService.deleteTrip(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Trip deleted successfully');
      logger.success('Trip deleted', { component: 'TripDetailPage', tripId });
      router.push('/trips');
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to delete trip';
      toast.error(errorMessage);
      logger.error('Trip deletion failed', { component: 'TripDetailPage', tripId }, error);
    },
  });

  const handleDelete = () => {
    if (confirm('Are you sure you want to delete this trip? This action cannot be undone.')) {
      logger.userAction('Delete trip', 'Trip detail delete button', { component: 'TripDetailPage', tripId });
      deleteMutation.mutate(tripId);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="relative w-10 h-10">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-800 border-t-white"></div>
        </div>
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-semibold text-white mb-2">Trip Not Found</h2>
        <p className="text-neutral-500 mb-6">The trip you're looking for doesn't exist.</p>
        <Link href="/trips" className="inline-flex items-center gap-2 bg-white text-black px-6 py-3 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors">
          ← Back to Trips
        </Link>
      </div>
    );
  }

  const getStatusIcon = () => {
    switch (trip.status) {
      case 'confirmed':
        return <CheckCircle className="w-4 h-4 text-white" />;
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-neutral-400" />;
      case 'cancelled':
        return <XCircle className="w-4 h-4 text-neutral-400" />;
      default:
        return <Clock className="w-4 h-4 text-neutral-400" />;
    }
  };

  const getStatusColor = () => {
    switch (trip.status) {
      case 'confirmed':
        return 'bg-white text-black border-white';
      case 'completed':
        return 'bg-transparent text-neutral-400 border-neutral-700';
      case 'cancelled':
        return 'bg-transparent text-neutral-500 border-neutral-700';
      default:
        return 'bg-transparent text-neutral-500 border-neutral-700';
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          <Link href="/trips" className="p-2 hover:bg-neutral-800 rounded-xl transition-colors">
            <ArrowLeft className="w-5 h-5 text-neutral-400" />
          </Link>
          <div>
            <h1 className="text-3xl font-semibold text-white">{trip.name}</h1>
            <div className="flex items-center gap-2 mt-3">
              {getStatusIcon()}
              <span className={`px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor()}`}>
                {trip.status}
              </span>
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => router.push(`/trips/${tripId}/edit`)}
            className="inline-flex items-center gap-2 px-5 py-2.5 border border-neutral-700 text-white rounded-full text-sm font-medium hover:bg-neutral-800 transition-colors"
          >
            <Edit className="w-4 h-4" />
            Edit
          </button>
          <button
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-black rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>

      {/* Quick Access Cards */}
      <div className="grid grid-cols-5 gap-3">
        {[
          { href: `/trips/${tripId}/itinerary`,       icon: Sparkles,     label: 'AI Itinerary',    sub: 'Day-by-day plans'    },
          { href: `/trips/${tripId}/participants`,    icon: Users,        label: 'Participants',     sub: 'Manage members'      },
          { href: `/trips/${tripId}/planning-tools`,  icon: Compass,      label: 'Planning Tools',  sub: 'Weather & maps'      },
          { href: `/trips/${tripId}/files`,           icon: FileText,     label: 'Files',           sub: 'Docs & bookings'     },
          { href: `/trips/${tripId}/questionnaires`,  icon: ClipboardList,label: 'Questionnaires',  sub: 'Group preferences'   },
        ].map(({ href, icon: Icon, label, sub }) => (
          <Link
            key={href}
            href={href}
            className="flex flex-col bg-neutral-900 border border-neutral-800 rounded-2xl p-5 hover:border-neutral-600 hover:bg-neutral-800/60 transition-all group"
          >
            <div className="w-9 h-9 rounded-xl bg-neutral-800 flex items-center justify-center mb-4 group-hover:bg-neutral-700 transition-colors flex-shrink-0">
              <Icon className="w-4 h-4 text-neutral-400" />
            </div>
            <p className="text-sm font-medium text-white mb-1 leading-tight">{label}</p>
            <p className="text-xs text-neutral-500 leading-snug">{sub}</p>
          </Link>
        ))}
      </div>

      {/* Trip Details */}
      <div className="grid md:grid-cols-3 gap-6">
        {/* Main Info */}
        <div className="md:col-span-2 space-y-6">
          <div className="bg-neutral-900 rounded-2xl border border-neutral-800 p-6">
            <h2 className="text-lg font-semibold text-white mb-6">Trip Information</h2>
            <div className="space-y-5">
              <div className="flex items-start">
                <div className="w-9 h-9 rounded-xl bg-neutral-800 flex items-center justify-center mr-3 flex-shrink-0">
                  <MapPin className="w-4 h-4 text-neutral-400" />
                </div>
                <div>
                  <p className="text-xs text-neutral-500 mb-1">Destination</p>
                  <p className="text-base font-medium text-white">{trip.destinations?.[0] || trip.destination || 'Unknown'}</p>
                </div>
              </div>
              <div className="flex items-start">
                <div className="w-9 h-9 rounded-xl bg-neutral-800 flex items-center justify-center mr-3 flex-shrink-0">
                  <Calendar className="w-4 h-4 text-neutral-400" />
                </div>
                <div>
                  <p className="text-xs text-neutral-500 mb-1">Dates</p>
                  <p className="text-base font-medium text-white">
                    {format(new Date(trip.start_date), 'MMM dd, yyyy')} -{' '}
                    {format(new Date(trip.end_date), 'MMM dd, yyyy')}
                  </p>
                </div>
              </div>
              {trip.budget && (
                <div className="flex items-start">
                  <div className="w-9 h-9 rounded-xl bg-neutral-800 flex items-center justify-center mr-3 flex-shrink-0">
                    <DollarSign className="w-4 h-4 text-neutral-400" />
                  </div>
                  <div>
                    <p className="text-xs text-neutral-500 mb-1">Budget</p>
                    <p className="text-base font-medium text-white">${trip.budget.toLocaleString()}</p>
                  </div>
                </div>
              )}
              {trip.description && (
                <div className="pt-4 border-t border-neutral-800">
                  <p className="text-xs text-neutral-500 mb-2">Description</p>
                  <p className="text-sm text-neutral-300">{trip.description}</p>
                </div>
              )}
            </div>
          </div>

          {/* Placeholder for Itinerary */}
          <div className="bg-neutral-900 rounded-2xl border border-neutral-800 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-white">Itinerary</h2>
              <Link
                href={`/trips/${tripId}/itinerary`}
                className="text-sm font-medium text-neutral-400 hover:text-white transition-colors"
              >
                Generate with AI
              </Link>
            </div>
            <div className="text-center py-12">
              <div className="w-12 h-12 rounded-2xl bg-neutral-800 flex items-center justify-center mx-auto mb-3">
                <Calendar className="w-6 h-6 text-neutral-600" />
              </div>
              <p className="text-sm font-medium text-white mb-1">No itinerary yet</p>
              <p className="text-xs text-neutral-500">Create a day-by-day plan for your trip</p>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Participants */}
          <div className="bg-neutral-900 rounded-2xl border border-neutral-800 p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-white">Participants</h2>
              <Link
                href={`/trips/${tripId}/participants`}
                className="text-sm font-medium text-neutral-400 hover:text-white transition-colors"
              >
                Invite
              </Link>
            </div>
            <div className="text-center py-8">
              <div className="w-12 h-12 rounded-2xl bg-neutral-800 flex items-center justify-center mx-auto mb-3">
                <Users className="w-6 h-6 text-neutral-600" />
              </div>
              <p className="text-sm text-neutral-500">No participants yet</p>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="bg-neutral-900 rounded-2xl border border-neutral-800 p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Quick Stats</h3>
            <div className="space-y-1">
              <div className="flex justify-between items-center py-3 border-b border-neutral-800">
                <span className="text-sm text-neutral-500">Duration</span>
                <span className="text-sm font-medium text-white">
                  {Math.ceil(
                    (new Date(trip.end_date).getTime() - new Date(trip.start_date).getTime()) /
                      (1000 * 60 * 60 * 24)
                  )}{' '}
                  days
                </span>
              </div>
              <div className="flex justify-between items-center py-3 border-b border-neutral-800">
                <span className="text-sm text-neutral-500">Created</span>
                <span className="text-sm font-medium text-white">
                  {format(new Date(trip.created_at), 'MMM dd, yyyy')}
                </span>
              </div>
              {trip.updated_at && trip.updated_at !== trip.created_at && (
                <div className="flex justify-between items-center py-3">
                  <span className="text-sm text-neutral-500">Last Updated</span>
                  <span className="text-sm font-medium text-white">
                    {format(new Date(trip.updated_at), 'MMM dd, yyyy')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Questionnaire Status */}
          <div className="bg-neutral-900 rounded-2xl border border-neutral-800 overflow-hidden">
            <div className="p-5 border-b border-neutral-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <MessageSquareDot className="w-4 h-4 text-neutral-500" />
                <h3 className="text-base font-semibold text-white">Questionnaire</h3>
              </div>
              {questionnaireResponses.length > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-white text-black">
                  <CheckCircle2 className="w-3 h-3" /> Done
                </span>
              )}
            </div>

            {!firstQuestionnaire ? (
              <div className="p-5 text-center">
                <div className="w-10 h-10 rounded-xl bg-neutral-800 flex items-center justify-center mx-auto mb-3">
                  <ClipboardList className="w-5 h-5 text-neutral-600" />
                </div>
                <p className="text-xs text-neutral-500 mb-3">No questionnaire found for this trip.</p>
                <Link
                  href={`/trips/${tripId}/questionnaires`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white transition-colors"
                >
                  Create one <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : questionnaireResponses.length === 0 ? (
              <div className="p-5">
                <p className="text-sm font-medium text-white truncate mb-1">{firstQuestionnaire.title}</p>
                <p className="text-xs text-neutral-500 mb-4">
                  {firstQuestionnaire.questions.length} question{firstQuestionnaire.questions.length !== 1 ? 's' : ''} &nbsp;&middot;&nbsp; No responses yet
                </p>
                <div className="flex items-center justify-between p-3 rounded-xl bg-neutral-800 border border-neutral-700">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-neutral-500"></div>
                    <span className="text-xs text-neutral-400">Awaiting responses</span>
                  </div>
                  <Link
                    href={`/trips/${tripId}/questionnaires`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-neutral-300 hover:text-white transition-colors"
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

                {/* Toggle to show/hide answers */}
                <button
                  onClick={() => setShowAnswers((v) => !v)}
                  className="w-full flex items-center justify-between p-3 rounded-xl bg-neutral-800 border border-neutral-700 hover:border-neutral-600 transition-colors group"
                >
                  <span className="text-xs font-medium text-neutral-300 group-hover:text-white transition-colors">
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
                          <p className="text-xs font-medium text-white bg-neutral-800 rounded-lg px-3 py-2">
                            {answer !== null && answer !== undefined ? String(answer) : <span className="text-neutral-600 italic">Not answered</span>}
                          </p>
                        </div>
                      );
                    })}
                    <Link
                      href={`/trips/${tripId}/questionnaires`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-neutral-400 hover:text-white transition-colors pt-1"
                    >
                      Edit answers <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
