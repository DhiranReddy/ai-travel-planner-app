'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ArrowLeft, Check, Loader2, Sparkles, UserPlus, X } from 'lucide-react';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { questionnaireService, type Question, type Questionnaire } from '@/lib/questionnaire-service';
import { logger } from '@/lib/logger';
import {
  EXPECTED_QUESTIONS,
  TRIP_STEPS,
  answerKey,
  cleanAnswers,
  flowProgress,
  hasAnswer,
  localToday,
  suggestTripName,
  tripLengthDays,
} from '@/lib/new-trip-flow';

const tripSchema = z.object({
  name: z.string().trim().min(3, 'Give the trip a name of at least 3 characters').max(100, 'Keep the name under 100 characters'),
  destination: z.string().trim().min(2, 'Add a destination'),
  origin: z.string().trim().optional(),
  start_date: z.string().min(1, 'Pick a start date').refine((v) => v >= localToday(), 'Pick a start date from today onwards'),
  end_date: z.string().min(1, 'Pick an end date'),
  description: z.string().optional(),
  budget: z.preprocess(
    (value) => value === '' || (typeof value === 'number' && Number.isNaN(value)) ? undefined : value,
    z.number({ message: 'Enter the budget as a number.' }).min(0, 'Budget can’t be negative.').optional(),
  ),
}).refine((data) => new Date(data.end_date) >= new Date(data.start_date), {
  message: 'The trip has to end on or after the day it starts',
  path: ['end_date'],
});

type TripFormData = z.infer<typeof tripSchema>;
type TripFormInput = z.input<typeof tripSchema>;
const TRIP_DRAFT_KEY = 'wandrai_new_trip_draft_v1';

/** The fields each step checks before moving on. */
const STEP_FIELDS: Record<(typeof TRIP_STEPS)[number], (keyof TripFormInput)[]> = {
  where: ['destination', 'origin'],
  when: ['start_date', 'end_date'],
  details: ['name', 'budget', 'description'],
};

/** Unfinished input saved before an app restart or background eviction. */
function readTripDraft(): Partial<TripFormInput> | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const saved = localStorage.getItem(TRIP_DRAFT_KEY);
    return saved ? JSON.parse(saved) : undefined;
  } catch {
    localStorage.removeItem(TRIP_DRAFT_KEY);
    return undefined;
  }
}

const inputClass =
  'w-full rounded-2xl border border-line bg-white px-4 py-3.5 text-[16px] text-neutral-950 placeholder:text-neutral-400 transition-colors focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/15';
const labelClass = 'mb-2 block text-sm font-medium text-neutral-800';
const errorClass = 'mt-1.5 text-sm text-red-700';

/**
 * A new trip, one question per screen: where, when, the details, then the group's
 * preferences, and straight on to the plan. Built for a phone first.
 */
export default function NewTripPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => authService.getCurrentUser(), staleTime: 5 * 60 * 1000 });
  const userCurrency = me?.currency_preference || 'USD';
  const hometownLabel = me?.hometown?.label;
  const [restoredDraft] = useState(readTripDraft);

  const [step, setStep] = useState(0);
  const [creating, setCreating] = useState(false);
  const [tripId, setTripId] = useState<string | null>(null);
  const [questionnaire, setQuestionnaire] = useState<Questionnaire | null>(null);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const advanceTimer = useRef<number | null>(null);

  const { register, trigger, handleSubmit, setValue, getValues, control, subscribe, formState: { errors } } =
    useForm<TripFormInput, unknown, TripFormData>({ resolver: zodResolver(tripSchema), defaultValues: restoredDraft });

  // Trips start from home unless the person says otherwise.
  useEffect(() => {
    if (hometownLabel && !getValues('origin')) setValue('origin', hometownLabel);
  }, [hometownLabel, getValues, setValue]);

  useEffect(() => subscribe({
    formState: { values: true },
    callback: ({ values }) => {
      const hasContent = Object.values(values).some((entry) => entry !== undefined && entry !== '');
      if (hasContent) localStorage.setItem(TRIP_DRAFT_KEY, JSON.stringify(values));
    },
  }), [subscribe]);

  // Prefill from links elsewhere in the app (?destination=… or ?prompt=…).
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const destination = searchParams.get('destination');
    const prompt = searchParams.get('prompt');
    if (destination) setValue('destination', destination);
    else if (prompt) setValue('description', prompt);
  }, [setValue]);

  // Move focus to the new screen's heading, so screen readers announce it.
  useEffect(() => {
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    advanceTimer.current = null;
    if (step > 0) headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [step]);

  const questions: Question[] = questionnaire?.questions ?? [];
  const questionCount = questionnaire ? questions.length : EXPECTED_QUESTIONS;
  const tripStep = step < TRIP_STEPS.length ? TRIP_STEPS[step] : null;
  const questionIndex = step - TRIP_STEPS.length;
  const question = !tripStep && questionIndex < questions.length ? questions[questionIndex] : null;
  const isFinal = !!tripId && questionnaire !== null && questionIndex === questions.length;
  const progress = flowProgress(step, questionCount);

  const [startDate, endDate, destination] = useWatch({ control, name: ['start_date', 'end_date', 'destination'] });
  const days = tripLengthDays(startDate, endDate);

  const createTrip = async (data: TripFormData) => {
    if (creating) return;
    setCreating(true);
    try {
      const trip = await tripService.createTrip(data);
      localStorage.removeItem(TRIP_DRAFT_KEY);
      await queryClient.invalidateQueries({ queryKey: ['trips'] });
      logger.success('Trip created', { component: 'NewTripPage', tripId: trip.id });
      setTripId(trip.id);
      // Every new trip comes with the preferences questionnaire; answering it here saves a trip back.
      const list = await questionnaireService.getTripQuestionnaires(trip.id).catch(() => []);
      const prefs = list.find((q) => q.is_active && q.title === 'Trip preferences') ?? list.find((q) => q.is_active);
      if (!prefs?.questions.length) {
        toast.success('Trip created');
        router.push(`/trips/${trip.id}`);
        return;
      }
      setQuestionnaire(prefs);
      setStep(TRIP_STEPS.length);
    } catch (error: any) {
      toast.error(error.response?.data?.detail || error.message || "Couldn't create the trip. Try again.");
      logger.error('Trip creation failed', { component: 'NewTripPage' }, error);
    } finally {
      setCreating(false);
    }
  };

  const next = async () => {
    if (tripStep) {
      if (!(await trigger(STEP_FIELDS[tripStep]))) return;
      if (tripStep === 'when' && !getValues('name')) setValue('name', suggestTripName(getValues('destination')));
      if (tripStep === 'details') return handleSubmit(createTrip)();
    }
    setStep((s) => s + 1);
  };

  const back = () => setStep((s) => Math.max(0, s - 1));

  const saveAnswers = async () => {
    if (!questionnaire) return true;
    setSaving(true);
    try {
      await questionnaireService.submitResponse({ questionnaire_id: questionnaire.id, answers: cleanAnswers(answers) });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['questionnaires', tripId] }),
        queryClient.invalidateQueries({ queryKey: ['questionnaire-responses', questionnaire.id] }),
      ]);
      return true;
    } catch (err: any) {
      toast.error(err.response?.data?.detail || "Couldn't save your answers. Try again.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const finish = async (to: 'plan' | 'invite') => {
    if (!tripId || !(await saveAnswers())) return;
    router.push(to === 'plan' ? `/trips/${tripId}/itinerary?generate=1` : `/trips/${tripId}/participants`);
  };

  // Leaving part-way: before the trip exists the draft is kept; after, the trip page asks for the rest.
  const close = () => router.push(tripId ? `/trips/${tripId}` : '/trips');

  const answer = question ? answers[answerKey(question, questionIndex)] : undefined;
  const setAnswer = (value: unknown, advance = false) => {
    if (!question) return;
    setAnswers((prev) => ({ ...prev, [answerKey(question, questionIndex)]: value }));
    // Single choices move on by themselves, like a native picker. One move per screen,
    // however many times the option is tapped.
    if (advance && !advanceTimer.current) advanceTimer.current = window.setTimeout(() => setStep((s) => s + 1), 220);
  };
  const questionDone = !question || !question.required || hasAnswer(answer);

  const primaryLabel = tripStep === 'details'
    ? (creating ? 'Creating trip…' : 'Create trip')
    : question && !question.required && !hasAnswer(answer) ? 'Skip' : 'Continue';

  return (
    <div className="safe-top mx-auto flex max-w-xl flex-col md:min-h-[calc(100dvh-10rem)] md:pb-10">
      {/* Top: close, and how far along this is */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={close}
          aria-label={tripId ? 'Finish later' : 'Close'}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-ink"
        >
          <X className="h-[18px] w-[18px]" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-fog" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Progress">
            <div className="h-full rounded-full bg-signal transition-[width] duration-500 ease-out" style={{ width: `${progress * 100}%` }} />
          </div>
          <p className="mt-1.5 text-xs text-neutral-500">
            {tripStep
              ? `Your trip · ${step + 1} of ${TRIP_STEPS.length}`
              : isFinal ? 'All set' : `Preferences · ${questionIndex + 1} of ${questions.length}`}
          </p>
        </div>
        {tripId && !isFinal && (
          <button type="button" onClick={close} className="shrink-0 text-sm font-medium text-neutral-600">
            Finish later
          </button>
        )}
      </div>

      <form
        key={step}
        onSubmit={(e) => { e.preventDefault(); if (questionDone && !isFinal) void next(); }}
        className="mt-8 flex flex-1 flex-col animate-fade-in"
        noValidate
      >
        {tripStep === 'where' && (
          <section className="space-y-6">
            <StepHeading ref={headingRef} title="Where are you going?" hint="A city, a region or a country." />
            {restoredDraft && <p className="-mt-3 text-sm font-medium text-signal" role="status">Your unfinished trip was restored.</p>}
            <div>
              <label htmlFor="destination" className="sr-only">Destination</label>
              <input {...register('destination')} id="destination" className={inputClass} placeholder="Goa, India" autoComplete="off" enterKeyHint="next" autoFocus />
              {errors.destination && <p role="alert" className={errorClass}>{errors.destination.message}</p>}
            </div>
            <div>
              <label htmlFor="origin" className={labelClass}>Starting from</label>
              <input {...register('origin')} id="origin" className={inputClass} placeholder={hometownLabel || 'Your city'} autoComplete="address-level2" enterKeyHint="next" />
              <p className="mt-1.5 text-xs text-neutral-500">Your hometown, unless this trip starts somewhere else.</p>
            </div>
          </section>
        )}

        {tripStep === 'when' && (
          <section className="space-y-6">
            <StepHeading ref={headingRef} title="When is the trip?" hint={destination ? `Your dates in ${destination.split(',')[0]}.` : undefined} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="start_date" className={labelClass}>From</label>
                <input {...register('start_date')} id="start_date" type="date" min={localToday()} className={inputClass} />
              </div>
              <div>
                <label htmlFor="end_date" className={labelClass}>To</label>
                <input {...register('end_date')} id="end_date" type="date" min={startDate || localToday()} className={inputClass} />
              </div>
            </div>
            {(errors.start_date || errors.end_date) && (
              <p role="alert" className={errorClass}>{errors.start_date?.message || errors.end_date?.message}</p>
            )}
            {days && !errors.end_date && (
              <p className="rounded-2xl bg-mint-soft px-4 py-3 text-sm text-ink" aria-live="polite">
                {days} {days === 1 ? 'day' : 'days'}. WandrAI plans each one.
              </p>
            )}
          </section>
        )}

        {tripStep === 'details' && (
          <section className="space-y-6">
            <StepHeading ref={headingRef} title="A few details" hint="Only the name is needed. The rest helps the plan." />
            <div>
              <label htmlFor="name" className={labelClass}>Trip name</label>
              <input {...register('name')} id="name" className={inputClass} placeholder="Summer in Goa" enterKeyHint="next" />
              {errors.name && <p role="alert" className={errorClass}>{errors.name.message}</p>}
            </div>
            <div>
              <label htmlFor="budget" className={labelClass}>Budget for the trip ({userCurrency})</label>
              <input {...register('budget', { valueAsNumber: true })} id="budget" type="number" inputMode="decimal" min="0" step="any" className={inputClass} placeholder="Optional" enterKeyHint="next" />
              {errors.budget && <p role="alert" className={errorClass}>{errors.budget.message}</p>}
            </div>
            <div>
              <label htmlFor="description" className={labelClass}>Anything WandrAI should know</label>
              <textarea {...register('description')} id="description" rows={3} className={`${inputClass} resize-none`} placeholder="The occasion, who is coming, must-sees" />
            </div>
          </section>
        )}

        {question && (
          <section className="space-y-6">
            <StepHeading
              ref={headingRef}
              title={question.question_text}
              hint={question.help_text || (question.required ? undefined : 'Optional.')}
            />
            <QuestionInput question={question} value={answer} onChange={setAnswer} />
          </section>
        )}

        {isFinal && (
          <section className="space-y-6">
            <StepHeading ref={headingRef} title="Ready to plan" hint="WandrAI builds a day-by-day plan from your dates, budget and answers. It takes about a minute." />
            <ul className="space-y-2 rounded-3xl border border-line p-5 text-sm text-neutral-700">
              <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden /> {getValues('name')}</li>
              <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden /> {days ? `${days} ${days === 1 ? 'day' : 'days'} in ${destination}` : destination}</li>
              <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-signal" aria-hidden /> {Object.keys(cleanAnswers(answers)).length} of {questions.length} preferences answered</li>
            </ul>
            <p className="text-sm text-neutral-500">Travelling with others? Invite them first and the plan can wait for their answers too.</p>
          </section>
        )}

        {/* Actions: pinned above the home bar on a phone, under the content on larger screens */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur md:static md:mt-10 md:border-0 md:bg-transparent md:p-0">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            {step > 0 && step !== TRIP_STEPS.length && !isFinal && (
              <button type="button" onClick={back} aria-label="Back" className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line text-ink">
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </button>
            )}
            {isFinal ? (
              <>
                <button type="button" onClick={() => finish('invite')} disabled={saving} className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full border border-line px-4 text-[15px] font-medium text-ink disabled:opacity-60">
                  <UserPlus className="h-4 w-4" aria-hidden /> Invite first
                </button>
                <button type="button" onClick={() => finish('plan')} disabled={saving} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-signal px-5 text-[15px] font-medium text-white disabled:opacity-60">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
                  Make my plan
                </button>
              </>
            ) : (
              <button
                type="submit"
                disabled={creating || !questionDone}
                className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-signal px-5 text-[15px] font-medium text-white transition-opacity disabled:opacity-50"
              >
                {creating && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {primaryLabel}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}

function StepHeading({ title, hint, ref }: { title: string; hint?: string; ref: React.Ref<HTMLHeadingElement> }) {
  return (
    <div>
      <h1 ref={ref} tabIndex={-1} className="font-serif text-3xl leading-tight text-neutral-950 outline-none sm:text-4xl">{title}</h1>
      {hint && <p className="mt-2 text-[15px] text-neutral-500">{hint}</p>}
    </div>
  );
}

/** One answer control per question type, sized for thumbs. */
function QuestionInput({ question, value, onChange }: { question: Question; value: unknown; onChange: (value: unknown, advance?: boolean) => void }) {
  const option = (label: string, selected: boolean, onClick: () => void, multi = false) => (
    <button
      key={label}
      type="button"
      role={multi ? 'checkbox' : 'radio'}
      aria-checked={selected}
      onClick={onClick}
      className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-[15px] transition-colors ${
        selected ? 'border-signal bg-mint-soft font-medium text-ink' : 'border-line bg-white text-neutral-800'
      }`}
    >
      {label}
      <span className={`grid h-6 w-6 shrink-0 place-items-center ${multi ? 'rounded-md' : 'rounded-full'} border ${selected ? 'border-signal bg-signal text-white' : 'border-neutral-300'}`} aria-hidden>
        {selected && <Check className="h-3.5 w-3.5" />}
      </span>
    </button>
  );

  switch (question.question_type) {
    case 'multiple_choice':
      return (
        <div role="radiogroup" aria-label={question.question_text} className="space-y-2.5">
          {(question.options ?? []).map((o) => option(o, value === o, () => onChange(o, true)))}
        </div>
      );
    case 'multi_select': {
      const picked = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div role="group" aria-label={question.question_text} className="space-y-2.5">
          {(question.options ?? []).map((o) =>
            option(o, picked.includes(o), () => onChange(picked.includes(o) ? picked.filter((p) => p !== o) : [...picked, o]), true),
          )}
        </div>
      );
    }
    case 'yes_no':
      return (
        <div role="radiogroup" aria-label={question.question_text} className="space-y-2.5">
          {['Yes', 'No'].map((o) => option(o, value === o, () => onChange(o, true)))}
        </div>
      );
    case 'rating': {
      const min = question.min_value ?? 1;
      const max = question.max_value ?? 5;
      return (
        <div role="radiogroup" aria-label={question.question_text} className="flex flex-wrap gap-2">
          {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
            <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => onChange(n, true)}
              className={`grid h-14 w-14 place-items-center rounded-2xl border text-lg ${value === n ? 'border-signal bg-mint-soft font-medium' : 'border-line'}`}>
              {n}
            </button>
          ))}
        </div>
      );
    }
    case 'number':
      return <input type="number" inputMode="decimal" aria-label={question.question_text} value={(value as string | number | undefined) ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} className={inputClass} enterKeyHint="next" />;
    case 'date':
      return <input type="date" aria-label={question.question_text} value={(value as string | undefined) ?? ''} onChange={(e) => onChange(e.target.value)} className={inputClass} />;
    default:
      return (
        <textarea
          aria-label={question.question_text}
          value={(value as string | undefined) ?? ''}
          onChange={(e) => onChange(e.target.value)}
          rows={4}
          className={`${inputClass} resize-none`}
          placeholder="Type here, or skip"
        />
      );
  }
}
