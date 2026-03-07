'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { questionnaireService, type Questionnaire } from '@/lib/questionnaire-service';
import { tripService } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { ArrowLeft, ClipboardList, Users, ChevronDown, ChevronUp, Trash2, CheckCircle2, Link2, Check } from 'lucide-react';
import { format } from 'date-fns';

function QuestionnaireCard({
  questionnaire,
  tripId,
  onDelete,
  isDeleting,
}: {
  questionnaire: Questionnaire;
  tripId: string;
  onDelete: (id: string, title: string) => void;
  isDeleting: boolean;
}) {
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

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

  const isAnswered = existingResponses.length > 0;
  const savedAnswers = isAnswered ? existingResponses[0].answers : null;

  const allRequired = questionnaire.questions
    .every((q, idx) => !q.required || answers[q.id || String(idx)]?.trim());

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      console.log('🔍 [SUBMIT] Submitting response for questionnaire:', questionnaire.id);
      console.log('🔍 [SUBMIT] Answers:', answers);
      
      await questionnaireService.submitResponse({
        questionnaire_id: questionnaire.id,
        answers: answers,
      });
      
      console.log('✅ [SUBMIT] Response submitted successfully');
      
      // Invalidate ALL related queries
      await queryClient.invalidateQueries({ queryKey: ['questionnaire-responses', questionnaire.id] });
      await queryClient.invalidateQueries({ queryKey: ['questionnaires', tripId] });
      await queryClient.refetchQueries({ queryKey: ['questionnaire-responses', questionnaire.id] });
      
      console.log('✅ [SUBMIT] Queries invalidated and refetched');
      
      toast.success('Responses submitted successfully!');
    } catch (err: any) {
      console.error('❌ [SUBMIT] Failed to submit:', err);
      toast.error(err.response?.data?.detail || 'Failed to submit responses');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-neutral-900 rounded-2xl border border-neutral-800 overflow-hidden">
      {/* Card header */}
      <div className="p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <h3 className="text-base font-semibold text-white truncate">{questionnaire.title}</h3>
              {isAnswered ? (
                <span className="flex-shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-white text-black">
                  <CheckCircle2 className="w-3 h-3" /> Done
                </span>
              ) : (
                <span className={`flex-shrink-0 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  questionnaire.is_active ? 'text-neutral-300 border-neutral-600' : 'text-neutral-500 border-neutral-800'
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
              <span>Created {format(new Date(questionnaire.created_at), 'MMM d, yyyy')}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={handleCopyLink}
              className={`p-2 rounded-xl transition-colors ${
                linkCopied ? 'text-emerald-400 bg-emerald-500/10' : 'text-neutral-600 hover:text-white hover:bg-neutral-800'
              }`}
              title="Copy link to share"
            >
              {linkCopied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
            </button>
            <button
              onClick={() => onDelete(questionnaire.id, questionnaire.title)}
              disabled={isDeleting}
              className="p-2 text-neutral-600 hover:text-red-400 hover:bg-neutral-800 rounded-xl transition-colors disabled:opacity-40"
              title="Delete questionnaire"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium border border-neutral-700 text-neutral-300 hover:border-neutral-500 hover:text-white transition-colors"
            >
              {expanded ? 'Hide' : isAnswered ? 'View Answers' : 'Answer'}
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Expandable panel */}
      {expanded && (
        <div className="border-t border-neutral-800">
          {isAnswered ? (
            /* ── Answered view ── */
            <div className="p-6 space-y-4">
              {questionnaire.questions.map((question, idx) => {
                const qKey = question.id || String(idx);
                const answer = savedAnswers?.[qKey] ?? savedAnswers?.[String(idx)] ?? null;
                return (
                  <div key={qKey} className="space-y-1.5">
                    <div className="flex items-start gap-2">
                      <span className="flex-shrink-0 w-5 h-5 rounded-md bg-neutral-800 flex items-center justify-center text-xs font-medium text-neutral-500">
                        {idx + 1}
                      </span>
                      <p className="text-xs text-neutral-400 leading-snug">{question.question_text}</p>
                    </div>
                    <p className="ml-7 text-sm font-medium text-white bg-neutral-800 rounded-xl px-3 py-2">
                      {answer !== null && answer !== undefined
                        ? String(answer)
                        : <span className="text-neutral-600 italic font-normal">Not answered</span>}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            /* ── Answer form ── */
            <div className="p-6 space-y-6">
              {questionnaire.questions.map((question, idx) => {
                const qKey = question.id || String(idx);
                return (
                  <div key={qKey} className="space-y-3">
                    <div className="flex items-start gap-2">
                      <span className="flex-shrink-0 w-6 h-6 rounded-lg bg-neutral-800 flex items-center justify-center text-xs font-medium text-neutral-400">
                        {idx + 1}
                      </span>
                      <p className="text-sm font-medium text-white leading-snug">
                        {question.question_text}
                        {question.required && <span className="text-neutral-600 ml-1">*</span>}
                      </p>
                    </div>

                    {question.question_type === 'multiple_choice' && question.options?.length ? (
                      <div className="ml-8 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {question.options.map((option) => (
                          <button
                            key={option}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qKey]: option }))}
                            className={`text-left px-4 py-2.5 rounded-xl text-sm border transition-all ${
                              answers[qKey] === option
                                ? 'bg-white text-black border-white font-medium'
                                : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:border-neutral-500 hover:text-white'
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    ) : question.question_type === 'yes_no' ? (
                      <div className="ml-8 flex gap-2">
                        {['Yes', 'No'].map((opt) => (
                          <button
                            key={opt}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qKey]: opt }))}
                            className={`px-6 py-2 rounded-xl text-sm border transition-all ${
                              answers[qKey] === opt
                                ? 'bg-white text-black border-white font-medium'
                                : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:border-neutral-500 hover:text-white'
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
                                ? 'bg-white text-black border-white'
                                : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:border-neutral-500 hover:text-white'
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <textarea
                        rows={2}
                        placeholder="Your answer..."
                        value={answers[qKey] || ''}
                        onChange={(e) => setAnswers((prev) => ({ ...prev, [qKey]: e.target.value }))}
                        className="ml-8 w-full corporate-input resize-none text-sm"
                      />
                    )}
                  </div>
                );
              })}

              <div className="flex items-center justify-between pt-2 border-t border-neutral-800">
                <p className="text-xs text-neutral-600">* Required fields</p>
                <button
                  onClick={handleSubmit}
                  disabled={submitting || !allRequired}
                  className="inline-flex items-center gap-2 bg-white text-black px-6 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors disabled:opacity-40"
                >
                  {submitting ? 'Submitting...' : 'Submit Responses'}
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
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-800 border-t-white"></div>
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
            className="inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-white transition-colors mb-3"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Trip
          </Link>
          <h1 className="text-3xl font-semibold text-white">Questionnaires</h1>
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
              onDelete={handleDelete}
              isDeleting={deleteMutation.isPending}
            />
          ))}
        </div>
      ) : (
        <div className="bg-neutral-900 rounded-2xl border border-neutral-800 p-16 text-center">
          <div className="w-14 h-14 rounded-2xl bg-neutral-800 flex items-center justify-center mx-auto mb-4">
            <ClipboardList className="w-7 h-7 text-neutral-600" />
          </div>
          <h3 className="text-base font-medium text-white mb-2">No questionnaires yet</h3>
          <p className="text-sm text-neutral-500">
            Questionnaires are auto-created when a trip is started. None exist for this trip yet.
          </p>
        </div>
      )}
    </div>
  );
}
