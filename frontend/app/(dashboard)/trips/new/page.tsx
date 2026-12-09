'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import Link from 'next/link';

const tripSchema = z.object({
  name: z.string().min(3, 'Trip name must be at least 3 characters'),
  destination: z.string().min(2, 'Destination is required'),
  start_date: z.string().min(1, 'Start date is required'),
  end_date: z.string().min(1, 'End date is required'),
  description: z.string().optional(),
  budget: z.preprocess(
    (value) => value === '' || (typeof value === 'number' && Number.isNaN(value)) ? undefined : value,
    z.number().min(0).optional(),
  ),
}).refine((data) => new Date(data.end_date) >= new Date(data.start_date), {
  message: 'End date must be after start date',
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
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userCurrency, setUserCurrency] = useState('USD');
  const [restoredDraft] = useState(readTripDraft);
  const draftRestored = restoredDraft !== undefined;

  // Get user's currency preference
  useEffect(() => {
    authService.getCurrentUser().then(user => {
      setUserCurrency(user.currency_preference || 'USD');
    }).catch(() => {
      // Fallback to USD if can't fetch user
      setUserCurrency('USD');
    });
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    subscribe,
    formState: { errors },
  } = useForm<TripFormData>({
    resolver: zodResolver(tripSchema),
    defaultValues: restoredDraft,
  });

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
      toast.success('Trip created successfully!');
      logger.success('Trip created', { component: 'NewTripPage', tripId: trip.id });
      
      // Redirect to trip detail page (questionnaire will be created there)
      router.push(`/trips/${trip.id}?new=true`);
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
    'w-full px-4 py-3 h-14 bg-white border border-neutral-100 rounded-2xl text-neutral-900 placeholder-neutral-400 text-base focus:outline-none focus:border-ink focus:ring-1 focus:ring-signal shadow-sm transition-all';
  const labelClass = 'block text-xs font-semibold text-neutral-500 mb-2 uppercase tracking-wider';
  const errorClass = 'mt-1.5 text-xs text-red-500';

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/trips" className="p-2 hover:bg-white rounded-2xl transition-colors shadow-sm bg-white/50 border border-neutral-100">
          <ArrowLeft className="w-5 h-5 text-neutral-600" />
        </Link>
        <div>
          <h1 className="text-2xl font-serif font-bold text-neutral-900">Create New Trip</h1>
          <p className="text-sm text-neutral-500 mt-0.5">Plan your next adventure</p>
          {draftRestored && (
            <p className="mt-1 text-xs font-medium text-emerald-700" role="status">
              Your unfinished trip was restored.
            </p>
          )}
        </div>
      </div>

      {/* Form card */}
      <div className="bg-white border border-neutral-100 rounded-2xl p-8 shadow-[0_4px_20px_rgba(87,72,53,0.02)]">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">

          {/* Trip Name */}
          <div>
            <label htmlFor="name" className={labelClass}>Trip Name *</label>
            <input
              {...register('name')}
              type="text"
              id="name"
              className={inputClass}
              placeholder="Summer Vacation in Bali"
            />
            {errors.name && <p className={errorClass}>{errors.name.message}</p>}
          </div>

          {/* Destination */}
          <div>
            <label htmlFor="destination" className={labelClass}>Destination *</label>
            <input
              {...register('destination')}
              type="text"
              id="destination"
              className={inputClass}
              placeholder="Bali, Indonesia"
            />
            {errors.destination && <p className={errorClass}>{errors.destination.message}</p>}
          </div>

          {/* Dates */}
            <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="start_date" className={labelClass}>Start Date *</label>
              <input
                {...register('start_date')}
                type="date"
                id="start_date"
                className={inputClass}
              />
              {errors.start_date && <p className={errorClass}>{errors.start_date.message}</p>}
            </div>
            <div>
              <label htmlFor="end_date" className={labelClass}>End Date *</label>
              <input
                {...register('end_date')}
                type="date"
                id="end_date"
                className={inputClass}
              />
              {errors.end_date && <p className={errorClass}>{errors.end_date.message}</p>}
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
              step="100"
            />
            <p className="mt-1.5 text-xs text-neutral-400">Using your preferred currency from settings</p>
            {errors.budget && <p className={errorClass}>{errors.budget.message}</p>}
          </div>

          {/* Description */}
          <div>
            <label htmlFor="description" className={labelClass}>Description</label>
            <textarea
              {...register('description')}
              id="description"
              rows={4}
              className={`${inputClass} resize-none`}
              placeholder="Tell us about your trip plans..."
            />
            {errors.description && <p className={errorClass}>{errors.description.message}</p>}
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-6 border-t border-neutral-100 mt-6">
            <Link
              href="/trips"
              className="px-6 py-3 border border-neutral-200 text-neutral-600 rounded-2xl text-sm font-semibold hover:bg-neutral-50 transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 bg-signal text-white px-8 py-3 rounded-2xl text-base font-semibold hover:bg-signal-hover transition-colors disabled:opacity-70 disabled:cursor-not-allowed shadow-lg"
            >
              {isLoading ? 'Creating…' : 'Create Trip'}
              {!isLoading && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
