import { differenceInCalendarDays, isValid, parseISO } from 'date-fns';
import type { Question } from './questionnaire-service';

/** The steps before the trip exists; the questionnaire's questions follow them. */
export const TRIP_STEPS = ['where', 'when', 'details'] as const;
export type TripStep = (typeof TRIP_STEPS)[number];

/** How many questions the default questionnaire has, for the progress bar before it has loaded. */
export const EXPECTED_QUESTIONS = 8;

/** Today as YYYY-MM-DD in the traveller's time zone (what a date input compares against). */
export function localToday(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Days in a trip, counting both ends; null until both dates make sense. */
export function tripLengthDays(start?: string, end?: string): number | null {
  if (!start || !end) return null;
  const a = parseISO(start);
  const b = parseISO(end);
  if (!isValid(a) || !isValid(b)) return null;
  const days = differenceInCalendarDays(b, a) + 1;
  return days > 0 ? days : null;
}

/** A name to start from: "Trip to Goa" for "Goa, India". */
export function suggestTripName(destination?: string) {
  const place = destination?.split(',')[0]?.trim();
  return place ? `Trip to ${place}` : '';
}

/** The key an answer is stored under, matching the questionnaire page. */
export const answerKey = (question: Question, index: number) => question.id || String(index);

export function hasAnswer(answer: unknown) {
  if (Array.isArray(answer)) return answer.length > 0;
  if (typeof answer === 'string') return answer.trim() !== '';
  return answer !== null && answer !== undefined;
}

/** Answers with empty entries dropped, so a skipped question is saved as unanswered. */
export function cleanAnswers(answers: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(answers)
      .filter(([, value]) => hasAnswer(value))
      .map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]),
  );
}

/** Progress through the whole flow, 0 to 1. */
export function flowProgress(stepIndex: number, questionCount: number) {
  const total = TRIP_STEPS.length + questionCount + 1; // + the final "make the plan" screen
  return Math.min(1, (stepIndex + 1) / total);
}
