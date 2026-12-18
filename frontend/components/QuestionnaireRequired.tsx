import Link from 'next/link';
import { ClipboardList } from 'lucide-react';

/** Shown in place of Generate until the traveller has answered the trip questionnaire. */
export function QuestionnaireRequired({ tripId, hasQuestionnaire }: { tripId: string; hasQuestionnaire: boolean }) {
  return (
    <div role="status" className="flex w-full animate-fade-in items-start gap-3 rounded-2xl border border-brass/30 bg-[#fbf6ee] p-4 text-left">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-brass">
        <ClipboardList className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-neutral-900">Answer the trip questionnaire first</p>
        <p className="mt-0.5 text-sm leading-6 text-neutral-600">
          {hasQuestionnaire
            ? 'Your plan is built from your answers: pace, budget, food and what you want to see. It takes about two minutes.'
            : 'Add a questionnaire and answer it, so the plan fits your pace, budget and interests.'}
        </p>
        <Link
          href={`/trips/${tripId}/questionnaires`}
          className="mt-3 inline-flex items-center rounded-full bg-signal px-4 py-2 text-sm font-medium text-white hover:bg-signal-hover"
        >
          {hasQuestionnaire ? 'Fill in the questionnaire' : 'Set up the questionnaire'}
        </Link>
      </div>
    </div>
  );
}
