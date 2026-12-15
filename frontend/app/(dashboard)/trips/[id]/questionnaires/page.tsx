'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { questionnaireService, type Questionnaire } from '@/lib/questionnaire-service';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { ArrowLeft, ClipboardList, Users, ChevronDown, ChevronUp, Trash2, CheckCircle2, Link2, Check, Edit2, Calendar as CalendarIcon } from 'lucide-react';
import { format } from 'date-fns';
import { parseTimestamp } from '@/lib/utils';

function QuestionnaireCard({
  questionnaire,
  tripId,
  onDelete,
  isDeleting,
}: {
  questionnaire: Questionnaire;
  tripId: string;
  /** Only the trip owner may delete; omitted for members. */
  onDelete?: (id: string, title: string) => void;
  isDeleting: boolean;
}) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [submitting, setSubmitting] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const handleCopyLink = () => {
    const url = `${window.location.origin}/trips/${tripId}/questionnaires`;
    navigator.clipboard.writeText(url).then(() => {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    });
  };

  // Always fetch existing responses — this is the source of truth
  const { data: existingResponses = [] } = useQuery({
    queryKey: ['questionnaire-responses', questionnaire.id],
    queryFn: () => questionnaireService.getResponses(questionnaire.id),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  // The owner receives everyone's responses; only the user's own counts as "answered".
  const myResponse = existingResponses.find((r) => r.is_mine);
  const isAnswered = Boolean(myResponse);
  const savedAnswers = myResponse?.answers ?? null;
  const responseId = myResponse?.id ?? null;

  // Check if all required questions are answered (handle arrays for multi_select)
  const allRequired = questionnaire.questions.every((q, idx) => {
    if (!q.required) return true;
    const qKey = q.id || String(idx);
    const answer = answers[qKey];
    if (Array.isArray(answer)) return answer.length > 0;
    if (typeof answer === 'string') return answer.trim() !== '';
    return answer !== null && answer !== undefined;
  });

  // Progress calculation
  const answeredCount = questionnaire.questions.filter((q, idx) => {
    const qKey = q.id || String(idx);
    const answer = answers[qKey];
    if (Array.isArray(answer)) return answer.length > 0;
    if (typeof answer === 'string') return answer.trim() !== '';
    return answer !== null && answer !== undefined;
  }).length;
  const progressPercent = (answeredCount / questionnaire.questions.length) * 100;

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      if (isEditing && responseId) {
        // Update existing response
        await questionnaireService.updateResponse(responseId, answers);
        toast.success('Responses updated successfully!');
        setIsEditing(false);
      } else {
        // Create new response
        await questionnaireService.submitResponse({
          questionnaire_id: questionnaire.id,
          answers: answers,
        });
        toast.success('Responses submitted successfully!');
      }
      
      // Invalidate ALL related queries
      await queryClient.invalidateQueries({ queryKey: ['questionnaire-responses', questionnaire.id] });
      await queryClient.invalidateQueries({ queryKey: ['questionnaires', tripId] });
      await queryClient.refetchQueries({ queryKey: ['questionnaire-responses', questionnaire.id] });
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Failed to submit responses');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm overflow-hidden">
      {/* Card header */}
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <h3 className="text-base font-semibold text-neutral-900 truncate">{questionnaire.title}</h3>
              {isAnswered ? (
                <span className="flex-shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-white text-neutral-900 border border-neutral-200">
                  <CheckCircle2 className="w-3 h-3" /> Done
                </span>
              ) : (
                <span className={`flex-shrink-0 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  questionnaire.is_active ? 'text-neutral-600 border-neutral-600' : 'text-neutral-500 border-neutral-100'
                }`}>
                  {questionnaire.is_active ? 'Active' : 'Closed'}
                </span>
              )}
            </div>
            {questionnaire.description && (
              <p className="text-sm text-neutral-500 mb-3">{questionnaire.description}</p>
            )}
            <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-600">
              <span className="flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" />
                {questionnaire.questions.length} question{questionnaire.questions.length !== 1 ? 's' : ''}
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                {existingResponses.length} response{existingResponses.length !== 1 ? 's' : ''}
              </span>
              <span>Created {format(parseTimestamp(questionnaire.created_at), 'MMM d, yyyy')}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={handleCopyLink}
              className={`p-2 rounded-xl transition-colors ${
                linkCopied ? 'text-emerald-600 bg-emerald-500/10' : 'text-neutral-600 hover:text-neutral-900 hover:bg-white'
              }`}
              title="Copy link to share"
            >
              {linkCopied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
            </button>
            {onDelete && (
              <button
                onClick={() => onDelete(questionnaire.id, questionnaire.title)}
                disabled={isDeleting}
                className="p-2 text-neutral-600 hover:text-red-600 hover:bg-white rounded-xl transition-colors disabled:opacity-40"
                title="Delete questionnaire"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium border border-neutral-200 text-neutral-600 hover:border-neutral-500 hover:text-neutral-900 transition-colors"
            >
              {expanded ? 'Hide' : isAnswered ? 'View Answers' : 'Answer'}
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Expandable panel */}
      {expanded && (
        <div className="border-t border-neutral-100">
          {isAnswered && !isEditing ? (
            /* ── Answered view ── */
            <div className="p-6 space-y-4">
              {/* Last updated timestamp */}
              {existingResponses[0]?.updated_at && (
                <div className="pb-3 border-b border-neutral-100">
                  <p className="text-xs text-neutral-500">
                    Last updated: {format(parseTimestamp(existingResponses[0].updated_at), 'MMM d, yyyy h:mm a')}
                  </p>
                </div>
              )}
              
              {questionnaire.questions.map((question, idx) => {
                const qKey = question.id || String(idx);
                const answer = savedAnswers?.[qKey] ?? savedAnswers?.[String(idx)] ?? null;
                
                // Format answer display (handle arrays for multi-select)
                const displayAnswer = () => {
                  if (answer === null || answer === undefined) {
                    return <span className="text-neutral-600 italic font-normal">Not answered</span>;
                  }
                  if (Array.isArray(answer)) {
                    return answer.join(', ');
                  }
                  return String(answer);
                };
                
                return (
                  <div key={qKey} className="space-y-1.5">
                    <div className="flex items-start gap-2">
                      <span className="flex-shrink-0 w-5 h-5 rounded-md bg-white flex items-center justify-center text-xs font-medium text-neutral-500">
                        {idx + 1}
                      </span>
                      <div className="flex-1">
                        <p className="text-xs text-neutral-500 leading-snug">{question.question_text}</p>
                        {question.help_text && (
                          <p className="text-xs text-neutral-600 italic mt-0.5">{question.help_text}</p>
                        )}
                      </div>
                    </div>
                    <p className="ml-7 text-sm font-medium text-neutral-900 bg-white rounded-xl px-3 py-2">
                      {displayAnswer()}
                    </p>
                  </div>
                );
              })}
              
              {/* Edit button */}
              <div className="pt-3 border-t border-neutral-100">
                <button
                  onClick={() => { setAnswers(savedAnswers ?? {}); setIsEditing(true); }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium bg-white text-neutral-900 hover:bg-neutral-100 transition-colors"
                >
                  <Edit2 className="w-4 h-4" />
                  Edit Responses
                </button>
              </div>
            </div>
          ) : (
            /* ── Answer form ── */
            <div className="p-6 space-y-6">
              {/* Progress bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-500">Progress</span>
                  <span className="text-neutral-900 font-medium">
                    {answeredCount} of {questionnaire.questions.length} answered
                  </span>
                </div>
                <div className="w-full h-2 bg-white rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-500 rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {questionnaire.questions.map((question, idx) => {
                const qKey = question.id || String(idx);
                return (
                  <div key={qKey} className="space-y-3">
                    <div className="flex items-start gap-2">
                      <span className="flex-shrink-0 w-6 h-6 rounded-lg bg-white flex items-center justify-center text-xs font-medium text-neutral-500">
                        {idx + 1}
                      </span>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-neutral-900 leading-snug">
                          {question.question_text}
                          {question.required && <span className="text-neutral-600 ml-1">*</span>}
                        </p>
                        {question.help_text && (
                          <p className="text-xs text-neutral-500 mt-1 italic">{question.help_text}</p>
                        )}
                      </div>
                    </div>

                    {question.question_type === 'multiple_choice' && question.options?.length ? (
                      <div className="ml-8 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {question.options.map((option) => (
                          <button
                            key={option}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qKey]: option }))}
                            className={`text-left px-4 py-2.5 rounded-xl text-sm border transition-all ${
                              answers[qKey] === option
                                ? 'bg-white text-neutral-900 border border-neutral-200 border-white font-medium'
                                : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-500 hover:text-neutral-900'
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    ) : question.question_type === 'multi_select' && question.options?.length ? (
                      <div className="ml-8 space-y-2">
                        {question.options.map((option) => {
                          const selectedArray = Array.isArray(answers[qKey]) ? answers[qKey] : [];
                          const isSelected = selectedArray.includes(option);
                          return (
                            <label
                              key={option}
                              className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm border cursor-pointer transition-all bg-white border-neutral-200 hover:border-neutral-500"
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  setAnswers((prev) => {
                                    const current = Array.isArray(prev[qKey]) ? prev[qKey] : [];
                                    if (e.target.checked) {
                                      return { ...prev, [qKey]: [...current, option] };
                                    } else {
                                      return { ...prev, [qKey]: current.filter((v: string) => v !== option) };
                                    }
                                  });
                                }}
                                className="w-4 h-4 rounded border-neutral-600 text-neutral-900 focus:ring-white focus:ring-offset-0"
                              />
                              <span className="text-neutral-600">{option}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : question.question_type === 'yes_no' ? (
                      <div className="ml-8 flex gap-2">
                        {['Yes', 'No'].map((opt) => (
                          <button
                            key={opt}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qKey]: opt }))}
                            className={`px-6 py-2 rounded-xl text-sm border transition-all ${
                              answers[qKey] === opt
                                ? 'bg-white text-neutral-900 border border-neutral-200 border-white font-medium'
                                : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-500 hover:text-neutral-900'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    ) : question.question_type === 'rating' ? (
                      <div className="ml-8 flex gap-2">
                        {[1, 2, 3, 4, 5].map((num) => (
                          <button
                            key={num}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qKey]: String(num) }))}
                            className={`w-10 h-10 rounded-xl text-sm font-medium border transition-all ${
                              answers[qKey] === String(num)
                                ? 'bg-white text-neutral-900 border border-neutral-200 border-white'
                                : 'bg-white text-neutral-600 border-neutral-200 hover:border-neutral-500 hover:text-neutral-900'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    ) : question.question_type === 'date' ? (
                      <div className="ml-8 relative">
                        <input
                          type="date"
                          value={answers[qKey] || ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [qKey]: e.target.value }))}
                          className="w-full bg-white text-neutral-900 rounded-xl px-4 py-2.5 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
                        />
                        <CalendarIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-500 pointer-events-none" />
                      </div>
                    ) : question.question_type === 'number' ? (
                      <div className="ml-8">
                        <input
                          type="number"
                          min={question.min_value}
                          max={question.max_value}
                          value={answers[qKey] || ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [qKey]: e.target.value }))}
                          placeholder={`${question.min_value !== undefined ? `Min: ${question.min_value}` : ''}${question.max_value !== undefined ? `, Max: ${question.max_value}` : ''}`}
                          className="w-full bg-white text-neutral-900 rounded-xl px-4 py-2.5 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20"
                        />
                      </div>
                    ) : (
                      <div className="ml-8">
                        <textarea
                          rows={2}
                          placeholder="Your answer..."
                          value={answers[qKey] || ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [qKey]: e.target.value }))}
                          className="w-full bg-white text-neutral-900 rounded-xl px-4 py-2.5 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-white/20 resize-none text-sm"
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                <div className="text-xs text-neutral-600">
                  {isEditing ? (
                    <button
                      onClick={() => {
                        setIsEditing(false);
                        setAnswers({});
                      }}
                      className="text-neutral-500 hover:text-neutral-900 transition-colors"
                    >
                      Cancel
                    </button>
                  ) : (
                    <span>* Required fields</span>
                  )}
                </div>
                <button
                  onClick={handleSubmit}
                  disabled={submitting || !allRequired}
                  className="inline-flex items-center gap-2 bg-white text-neutral-900 border border-neutral-200 px-6 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors disabled:opacity-40"
                >
                  {submitting ? (isEditing ? 'Updating...' : 'Submitting...') : (isEditing ? 'Update Responses' : 'Submit Responses')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function TripQuestionnairesPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;

  useEffect(() => {
    logger.componentMount('TripQuestionnairesPage', { tripId });
    return () => logger.componentUnmount('TripQuestionnairesPage');
  }, [tripId]);

  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const [currentUserId] = useState(() => authService.getStoredUser()?.id);
  const isOwner = Boolean(trip && trip.owner_id === currentUserId);

  const { data: allQuestionnaires = [], isLoading } = useQuery({
    queryKey: ['questionnaires', tripId],
    queryFn: () => questionnaireService.getTripQuestionnaires(tripId),
    enabled: !!tripId,
  });

  // Deduplicate by title — keep the most recent (last) per title
  const questionnaires = Object.values(
    allQuestionnaires.reduce<Record<string, Questionnaire>>((acc, q) => {
      acc[q.title] = q; // later entries overwrite earlier ones
      return acc;
    }, {})
  );

  const deleteMutation = useMutation({
    mutationFn: (questionnaireId: string) => questionnaireService.deleteQuestionnaire(questionnaireId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['questionnaires', tripId] });
      toast.success('Questionnaire deleted');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.detail || 'Failed to delete questionnaire');
    },
  });

  const handleDelete = (questionnaireId: string, title: string) => {
    if (confirm(`Delete "${title}"? This cannot be undone.`)) {
      deleteMutation.mutate(questionnaireId);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-100 border-t-white"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <Link
            href={`/trips/${tripId}`}
            className="inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-neutral-900 transition-colors mb-3"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Trip
          </Link>
          <h1 className="text-3xl font-semibold text-neutral-900">Questionnaires</h1>
          <p className="text-neutral-500 text-sm mt-1">{trip?.name}</p>
        </div>
      </div>

      {/* List */}
      {questionnaires.length > 0 ? (
        <div className="space-y-4">
          {questionnaires.map((questionnaire) => (
            <QuestionnaireCard
              key={questionnaire.id}
              questionnaire={questionnaire}
              tripId={tripId}
              onDelete={isOwner ? handleDelete : undefined}
              isDeleting={deleteMutation.isPending}
            />
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm p-16 text-center">
          <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center mx-auto mb-4">
            <ClipboardList className="w-7 h-7 text-neutral-600" />
          </div>
          <h3 className="text-base font-medium text-neutral-900 mb-2">No questionnaires yet</h3>
          <p className="text-sm text-neutral-500">
            Questionnaires are auto-created when a trip is started. None exist for this trip yet.
          </p>
        </div>
      )}
    </div>
  );
}
