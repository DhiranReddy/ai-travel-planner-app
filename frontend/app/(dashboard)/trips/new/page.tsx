'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import Link from 'next/link';

/** Today as YYYY-MM-DD in the traveller's time zone (what a date input compares against). */
function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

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
const TRIP_DRAFT_KEY = 'wandrai_new_trip_draft_v1';

/** Unfinished input saved before an app restart or background eviction. */
function readTripDraft(): Partial<TripFormData> | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const saved = localStorage.getItem(TRIP_DRAFT_KEY);
    return saved ? JSON.parse(saved) : undefined;
  } catch {
    localStorage.removeItem(TRIP_DRAFT_KEY);
    return undefined;
  }
}

export default function NewTripPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => authService.getCurrentUser(), staleTime: 5 * 60 * 1000 });
  const userCurrency = me?.currency_preference || 'USD';
  const [restoredDraft] = useState(readTripDraft);
  const draftRestored = restoredDraft !== undefined;


  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    subscribe,
    formState: { errors },
  } = useForm<z.input<typeof tripSchema>, unknown, TripFormData>({
    resolver: zodResolver(tripSchema),
    defaultValues: restoredDraft,
  });

  // Trips start from home unless the person says otherwise.
  const hometownLabel = me?.hometown?.label;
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

  // Prefill form from URL search params (dashboard interactions)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const destination = searchParams.get('destination');
      const prompt = searchParams.get('prompt');
      
      if (destination) {
        setValue('destination', destination);
        setValue('name', `Trip to ${destination}`);
      } else if (prompt) {
        setValue('description', prompt);
        setValue('name', prompt.slice(0, 30) + (prompt.length > 30 ? '...' : ''));
      }
    }
  }, [setValue]);

  const onSubmit = async (data: TripFormData) => {
    // Prevent double submission
    if (isSubmitting) {
      logger.debug('Submission already in progress, ignoring', { component: 'NewTripPage' });
      return;
    }

    logger.formSubmit('CreateTripForm', data, { component: 'NewTripPage' });
    setIsLoading(true);
    setIsSubmitting(true);

    try {
      const trip = await tripService.createTrip(data);
      localStorage.removeItem(TRIP_DRAFT_KEY);
      // The sidebar count, recent trips and dashboard all read the trips list.
      await queryClient.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Trip created');
      logger.success('Trip created', { component: 'NewTripPage', tripId: trip.id });
      
      router.push(`/trips/${trip.id}`);
    } catch (error: any) {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to create trip';
      toast.error(errorMessage);
      logger.error('Trip creation failed', { component: 'NewTripPage' }, error);
      setIsSubmitting(false);
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass =
    'w-full rounded-2xl border border-line bg-white px-4 py-3 text-[15px] text-neutral-950 placeholder:text-neutral-400 transition-colors focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/15';
  const labelClass = 'mb-2 block text-sm font-medium text-neutral-800';
  const errorClass = 'mt-1.5 text-sm text-red-700';

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="space-y-4">
        <Link href="/trips" className="inline-flex items-center gap-1.5 text-sm text-neutral-600 transition-colors hover:text-neutral-950">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My trips
        </Link>
        <div>
          <h1 className="font-serif text-4xl text-neutral-950 sm:text-5xl">New trip</h1>
          <p className="mt-2 text-sm text-neutral-500">Where and when. WandrAI plans the days once you have answered a few questions.</p>
          {draftRestored && (
            <p className="mt-1 text-xs font-medium text-signal" role="status">
              Your unfinished trip was restored.
            </p>
          )}
        </div>
      </div>

      {/* Form card */}
      <div className="rounded-3xl border border-line bg-white p-6 sm:p-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">

          {/* Trip Name */}
          <div>
            <label htmlFor="name" className={labelClass}>Trip name</label>
            <input
              {...register('name')}
              type="text"
              id="name"
              className={inputClass}
              placeholder="Summer in Bali"
            />
            {errors.name && <p role="alert" className={errorClass}>{errors.name.message}</p>}
          </div>

          {/* Destination */}
          <div>
            <label htmlFor="destination" className={labelClass}>Destination</label>
            <input
              {...register('destination')}
              type="text"
              id="destination"
              className={inputClass}
              placeholder="Bali, Indonesia"
            />
            {errors.destination && <p role="alert" className={errorClass}>{errors.destination.message}</p>}
          </div>

          {/* Origin */}
          <div>
            <label htmlFor="origin" className={labelClass}>Starting from</label>
            <input
              {...register('origin')}
              type="text"
              id="origin"
              className={inputClass}
              placeholder={hometownLabel || 'Your city'}
              autoComplete="address-level2"
            />
            <p className="mt-1.5 text-xs text-neutral-500">Your hometown, unless this trip starts somewhere else.</p>
          </div>

          {/* Dates */}
            <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="start_date" className={labelClass}>Start date</label>
              <input
                {...register('start_date')}
                type="date"
                min={localToday()}
                id="start_date"
                className={inputClass}
              />
              {errors.start_date && <p role="alert" className={errorClass}>{errors.start_date.message}</p>}
            </div>
            <div>
              <label htmlFor="end_date" className={labelClass}>End date</label>
              <input
                {...register('end_date')}
                type="date"
                min={localToday()}
                id="end_date"
                className={inputClass}
              />
              {errors.end_date && <p role="alert" className={errorClass}>{errors.end_date.message}</p>}
            </div>
          </div>

          {/* Budget */}
          <div>
            <label htmlFor="budget" className={labelClass}>Budget ({userCurrency})</label>
            <input
              {...register('budget', { valueAsNumber: true })}
              type="number"
              id="budget"
              className={inputClass}
              placeholder="5000"
              min="0"
              step="any"
            />
            <p className="mt-1.5 text-xs text-neutral-500">In {userCurrency}, your currency in Settings.</p>
            {errors.budget && <p role="alert" className={errorClass}>{errors.budget.message}</p>}
          </div>

          {/* Description */}
          <div>
            <label htmlFor="description" className={labelClass}>Description</label>
            <textarea
              {...register('description')}
              id="description"
              rows={4}
              className={`${inputClass} resize-none`}
              placeholder="Anything WandrAI should know: the occasion, who is coming, must-sees"
            />
            {errors.description && <p role="alert" className={errorClass}>{errors.description.message}</p>}
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 border-t border-line pt-6">
            <Link
              href="/trips"
              className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-fog hover:text-neutral-950"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-signal px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isLoading ? 'Creating…' : 'Create trip'}
              {!isLoading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
