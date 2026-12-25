'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { questionnaireService, type Questionnaire } from '@/lib/questionnaire-service';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import { ClipboardList, Users, ChevronDown, ChevronUp, Trash2, CheckCircle2, Link2, Check, Edit2 } from 'lucide-react';
import { format } from 'date-fns';
import { parseTimestamp } from '@/lib/utils';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/EmptyState';
import { Collapse } from '@/components/ui/collapse';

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
        toast.success('Answers saved');
        setIsEditing(false);
      } else {
        // Create new response
        await questionnaireService.submitResponse({
          questionnaire_id: questionnaire.id,
          answers: answers,
        });
        toast.success('Answers submitted');
      }
      
      // Invalidate ALL related queries
      await queryClient.invalidateQueries({ queryKey: ['questionnaire-responses', questionnaire.id] });
      await queryClient.invalidateQueries({ queryKey: ['questionnaires', tripId] });
      await queryClient.refetchQueries({ queryKey: ['questionnaire-responses', questionnaire.id] });
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Couldn't save your answers. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="overflow-hidden surface">
      {/* Card header: stacked on a phone, side by side from tablet width */}
      <div className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <h3 className="truncate text-base font-medium text-neutral-950">{questionnaire.title}</h3>
              {isAnswered ? (
                <span className="inline-flex flex-shrink-0 items-center gap-1 rounded-full bg-mint-soft px-2.5 py-0.5 text-xs font-medium text-ink">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Answered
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
              <span>Created {format(parseTimestamp(questionnaire.created_at), 'd MMM yyyy')}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:flex-shrink-0">
            <button
              onClick={handleCopyLink}
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors ${
                linkCopied ? 'text-signal bg-mint-soft' : 'text-neutral-600 hover:text-neutral-900 hover:bg-white'
              }`}
              title="Copy link to share"
              aria-label={linkCopied ? 'Link copied' : 'Copy link to these questions'}
            >
              {linkCopied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
            </button>
            {onDelete && (
              <button
                onClick={() => onDelete(questionnaire.id, questionnaire.title)}
                disabled={isDeleting}
                className="grid h-10 w-10 shrink-0 place-items-center text-neutral-600 hover:text-red-600 hover:bg-white rounded-xl transition-colors disabled:opacity-40"
                title="Delete questionnaire"
                aria-label={`Delete ${questionnaire.title}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className={`order-first inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors sm:order-none sm:h-10 sm:min-w-[9.5rem] sm:flex-none ${
                !expanded && !isAnswered
                  ? 'bg-signal text-white hover:bg-signal-hover'
                  : 'border border-line text-neutral-700 hover:bg-fog hover:text-neutral-950'
              }`}
            >
              {expanded ? 'Hide' : isAnswered ? 'View answers' : 'Answer'}
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Expandable panel */}
      <Collapse open={expanded} lazy>
        <div className="border-t border-line">
          {isAnswered && !isEditing ? (
            /* ── Answered view ── */
            <div className="p-4 space-y-4 sm:p-6">
              {/* Last updated timestamp */}
              {existingResponses[0]?.updated_at && (
                <div className="pb-3 border-b border-line">
                  <p className="text-xs text-neutral-500">
                    Last updated {format(parseTimestamp(existingResponses[0].updated_at), "d MMM yyyy 'at' h:mm a")}
                  </p>
                </div>
              )}
              
              {questionnaire.questions.map((question, idx) => {
                const qKey = question.id || String(idx);
                const answer = savedAnswers?.[qKey] ?? savedAnswers?.[String(idx)] ?? null;
                
                // Format answer display (handle arrays for multi-select)
                const displayAnswer = () => {
                  if (answer === null || answer === undefined) {
                    return <span className="font-normal text-neutral-500">Not answered</span>;
                  }
                  if (Array.isArray(answer)) {
                    return answer.join(', ');
                  }
                  return String(answer);
                };
                
                return (
                  <div key={qKey} className="space-y-1.5">
                    <div className="flex items-start gap-2">
                      <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md bg-fog text-xs font-medium text-neutral-600" aria-hidden="true">
                        {idx + 1}
                      </span>
                      <div className="flex-1">
                        <p className="text-xs text-neutral-500 leading-snug">{question.question_text}</p>
                        {question.help_text && (
                          <p className="mt-0.5 text-xs text-neutral-500">{question.help_text}</p>
                        )}
                      </div>
                    </div>
                    <p className="ml-7 rounded-xl bg-fog px-3 py-2 text-sm font-medium text-neutral-900">
                      {displayAnswer()}
                    </p>
                  </div>
                );
              })}
              
              {/* Edit button */}
              <div className="pt-3 border-t border-line">
                <button
                  onClick={() => { setAnswers(savedAnswers ?? {}); setIsEditing(true); }}
                  className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-medium text-neutral-800 transition-colors hover:bg-fog"
                >
                  <Edit2 className="h-4 w-4" aria-hidden="true" />
                  Edit answers
                </button>
              </div>
            </div>
          ) : (
            /* ── Answer form ── */
            <div className="p-4 space-y-6 sm:p-6">
              {/* Progress bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-500">Progress</span>
                  <span className="text-neutral-900 font-medium">
                    {answeredCount} of {questionnaire.questions.length} answered
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-fog" role="progressbar" aria-valuemin={0} aria-valuemax={questionnaire.questions.length} aria-valuenow={answeredCount} aria-label="Questions answered">
                  <div
                    className="h-full rounded-full bg-signal transition-all duration-500"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {questionnaire.questions.map((question, idx) => {
                const qKey = question.id || String(idx);
                return (
                  <div key={qKey} role="group" aria-labelledby={`q-${questionnaire.id}-${qKey}`} className="space-y-3">
                    <div className="flex items-start gap-2">
                      <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg bg-fog text-xs font-medium text-neutral-600" aria-hidden="true">
                        {idx + 1}
                      </span>
                      <div className="flex-1">
                        <p id={`q-${questionnaire.id}-${qKey}`} className="text-sm font-medium text-neutral-900 leading-snug">
                          {question.question_text}
                          {question.required && <span className="ml-1 text-neutral-500">(required)</span>}
                        </p>
                        {question.help_text && (
                          <p className="mt-1 text-xs text-neutral-500">{question.help_text}</p>
                        )}
                      </div>
                    </div>

                    {question.question_type === 'multiple_choice' && question.options?.length ? (
                      <div className="sm:ml-8 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {question.options.map((option) => (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={answers[qKey] === option}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qKey]: option }))}
                            className={`min-h-12 text-left px-4 py-2.5 rounded-xl text-[15px] sm:text-sm border transition-all ${
                              answers[qKey] === option
                                ? 'border-signal bg-mint-soft font-medium text-ink'
                                : 'border-line bg-white text-neutral-700 hover:border-neutral-400 hover:text-neutral-950'
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    ) : question.question_type === 'multi_select' && question.options?.length ? (
                      <div className="sm:ml-8 space-y-2">
                        {question.options.map((option) => {
                          const selectedArray = Array.isArray(answers[qKey]) ? answers[qKey] : [];
                          const isSelected = selectedArray.includes(option);
                          return (
                            <label
                              key={option}
                              className="flex min-h-12 items-center gap-3 px-4 py-2.5 rounded-xl text-[15px] border cursor-pointer transition-all bg-white border-neutral-200 hover:border-neutral-500"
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
                                className="h-4 w-4 rounded border-neutral-400 text-signal focus:ring-signal/30"
                              />
                              <span className="text-neutral-800">{option}</span>
                            </label>
                          );
                        })}
                      </div>
                    ) : question.question_type === 'yes_no' ? (
                      <div className="sm:ml-8 flex gap-2">
                        {['Yes', 'No'].map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            aria-pressed={answers[qKey] === opt}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qKey]: opt }))}
                            className={`px-6 py-2 rounded-xl text-sm border transition-all ${
                              answers[qKey] === opt
                                ? 'border-signal bg-mint-soft font-medium text-ink'
                                : 'border-line bg-white text-neutral-700 hover:border-neutral-400 hover:text-neutral-950'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    ) : question.question_type === 'rating' ? (
                      <div className="sm:ml-8 flex gap-2">
                        {[1, 2, 3, 4, 5].map((num) => (
                          <button
                            key={num}
                            type="button"
                            aria-pressed={answers[qKey] === String(num)}
                            aria-label={`${num} of 5`}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qKey]: String(num) }))}
                            className={`w-10 h-10 rounded-xl text-sm font-medium border transition-all ${
                              answers[qKey] === String(num)
                                ? 'border-signal bg-mint-soft font-medium text-ink'
                                : 'border-line bg-white text-neutral-700 hover:border-neutral-400 hover:text-neutral-950'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    ) : question.question_type === 'date' ? (
                      <div className="sm:ml-8 relative">
                        <input
                          type="date"
                          value={answers[qKey] || ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [qKey]: e.target.value }))}
                          aria-labelledby={`q-${questionnaire.id}-${qKey}`}
                          className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-neutral-900 placeholder:text-neutral-400 focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/15"
                        />
                      </div>
                    ) : question.question_type === 'number' ? (
                      <div className="sm:ml-8">
                        <input
                          type="number"
                          min={question.min_value}
                          max={question.max_value}
                          value={answers[qKey] || ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [qKey]: e.target.value }))}
                          placeholder={question.min_value !== undefined && question.max_value !== undefined ? `${question.min_value} to ${question.max_value}` : question.min_value !== undefined ? `At least ${question.min_value}` : question.max_value !== undefined ? `Up to ${question.max_value}` : ''}
                          aria-labelledby={`q-${questionnaire.id}-${qKey}`}
                          className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-neutral-900 placeholder:text-neutral-400 focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/15"
                        />
                      </div>
                    ) : (
                      <div className="sm:ml-8">
                        <textarea
                          rows={2}
                          placeholder="Your answer"
                          value={answers[qKey] || ''}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [qKey]: e.target.value }))}
                          aria-labelledby={`q-${questionnaire.id}-${qKey}`}
                          className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-neutral-900 placeholder:text-neutral-400 focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/15 resize-none text-sm"
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex items-center justify-between pt-2 border-t border-line">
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
                    <span>Answer the required questions to submit.</span>
                  )}
                </div>
                <button
                  onClick={handleSubmit}
                  disabled={submitting || !allRequired}
                  className="inline-flex items-center gap-2 rounded-full bg-signal px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-signal-hover disabled:opacity-40"
                >
                  {submitting ? 'Saving…' : isEditing ? 'Save answers' : 'Submit answers'}
                </button>
              </div>
            </div>
          )}
        </div>
      </Collapse>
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
      toast.error(error.response?.data?.detail || "Couldn't delete the questionnaire. Try again.");
    },
  });

  const addDefaultMutation = useMutation({
    mutationFn: () => questionnaireService.addDefaultQuestionnaire(tripId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['questionnaires', tripId] });
      toast.success('Trip preferences added');
    },
    onError: (error: any) => toast.error(error.response?.data?.detail || "Couldn't add the questions. Try again."),
  });

  const askConfirm = useConfirm();
  const handleDelete = async (questionnaireId: string, title: string) => {
    if (await askConfirm({
      title: 'Delete this questionnaire?',
      description: `“${title}” and everyone's answers will be deleted. This can't be undone.`,
      confirmLabel: 'Delete questionnaire',
      destructive: true,
    })) {
      deleteMutation.mutate(questionnaireId);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-line border-t-signal"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[22px] font-semibold leading-tight text-neutral-950 md:text-2xl md:font-medium">Questionnaires</h2>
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
        <EmptyState
          icon={ClipboardList}
          title="No questions for this trip yet"
          description={isOwner
            ? 'Add the standard trip-preference questions (stay, pace, food, things to avoid). Everyone on the trip answers them, and the AI plan uses the answers.'
            : 'The trip owner hasn’t added any questions yet.'}
          actionLabel={isOwner ? (addDefaultMutation.isPending ? 'Adding…' : 'Add trip preferences') : undefined}
          onAction={isOwner && !addDefaultMutation.isPending ? () => addDefaultMutation.mutate() : undefined}
        />
      )}
    </div>
  );
}
