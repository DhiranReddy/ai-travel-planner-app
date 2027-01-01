'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { tripPhase } from '@/lib/trip-status';
import { ArrowLeft, Save } from 'lucide-react';
import Link from 'next/link';

const tripSchema = z.object({
  name: z.string().trim().min(3, 'Give the trip a name of at least 3 characters').max(100, 'Keep the name under 100 characters'),
  destination: z.string().trim().min(2, 'Add a destination'),
  start_date: z.string().min(1, 'Pick a start date'),
  end_date: z.string().min(1, 'Pick an end date'),
  description: z.string().optional(),
  // An empty number input gives NaN; treat it as "no budget" (null clears it on the server).
  budget: z.preprocess((v) => (typeof v === 'number' && Number.isNaN(v) ? null : v), z.number({ message: 'Enter the budget as a number.' }).min(0, 'Budget can’t be negative.').nullable().optional()),
  status: z.enum(['planning', 'confirmed', 'completed', 'cancelled']),
}).refine((data) => new Date(data.end_date) >= new Date(data.start_date), {
  message: 'The trip has to end on or after the day it starts',
  path: ['end_date'],
});

type TripFormData = z.infer<typeof tripSchema>;

export default function EditTripPage() {
  const router = useRouter();
  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;
  const [isLoading, setIsLoading] = useState(false);

  const { data: trip, isLoading: isLoadingTrip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => authService.getCurrentUser(), staleTime: 5 * 60 * 1000 });
  const currency = (me?.currency_preference || 'USD').toUpperCase();

  const {
    register,
    handleSubmit,
    formState: { errors, dirtyFields },
    reset,
    control,
    setValue,
  } = useForm<z.input<typeof tripSchema>, unknown, TripFormData>({
    resolver: zodResolver(tripSchema),
  });
  // Before the reset below, so a trip that is already cached isn't missed.
  const [startDate, endDate, status] = useWatch({ control, name: ['start_date', 'end_date', 'status'] });

  useEffect(() => {
    if (trip) {
      reset({
        name: trip.name,
        destination: trip.destinations?.[0] || trip.destination || '',
        start_date: trip.start_date.split('T')[0],
        end_date: trip.end_date.split('T')[0],
        description: trip.description || '',
        budget: trip.budget,
        // The edit form only supports these workflow statuses; other trip
        // states (draft, collecting_responses, ...) fall back to "planning".
        status: (['planning', 'confirmed', 'completed', 'cancelled'] as const).includes(
          trip.status as TripFormData['status']
        )
          ? (trip.status as TripFormData['status'])
          : 'planning',
      });
    }
  }, [trip, reset]);

  // The dates decide whether the trip is under way or over; the owner picks only what's left.
  const phase = startDate ? tripPhase({ status: 'planning', start_date: startDate, end_date: endDate || startDate }) : 'upcoming';
  type StatusValue = TripFormData['status'];
  const statusOptions: Array<[StatusValue, string]> =
    phase === 'completed' ? [['completed', 'Completed'], ['cancelled', 'Cancelled']]
    : phase === 'in_progress' ? [[status === 'planning' ? 'planning' : 'confirmed', 'In progress'], ['cancelled', 'Cancelled']]
    : [['planning', 'Planning'], ['confirmed', 'Confirmed'], ['cancelled', 'Cancelled']];
  const allowed = statusOptions.map(([value]) => value);
  useEffect(() => {
    if (status && !allowed.includes(status)) setValue('status', allowed[0], { shouldDirty: true });
  }, [status, allowed.join(), setValue]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => tripService.updateTrip(tripId, data),
    onSuccess: (updatedTrip) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['trip', tripId] });
      toast.success('Trip updated');
      logger.success('Trip updated', { component: 'EditTripPage', tripId });
      router.push(`/trips/${tripId}`);
    },
    onError: (error: any) => {
      toast.error(error.message || 'Failed to update trip');
      logger.error('Trip update failed', { component: 'EditTripPage', tripId }, error);
    },
  });

  const onSubmit = async (data: TripFormData) => {
    logger.formSubmit('EditTripForm', data, { component: 'EditTripPage', tripId });
    // The form edits the first destination only; keep the rest of the list.
    const { destination, status, ...rest } = data;
    const payload: Record<string, unknown> = { ...rest, budget: data.budget ?? null };
    if (dirtyFields.destination) {
      payload.destinations = [destination.trim(), ...(trip?.destinations?.slice(1) ?? [])];
    }
    // Statuses the form doesn't list (draft, collecting_responses, ...) are left alone unless changed here.
    if (dirtyFields.status) payload.status = status;
    setIsLoading(true);
    try {
      await updateMutation.mutateAsync(payload);
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass =
    'w-full rounded-2xl border border-line bg-white px-4 py-3 text-[15px] text-neutral-950 placeholder:text-neutral-400 transition-colors focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/15';
  const labelClass = 'mb-2 block text-sm font-medium text-neutral-800';
  const errorClass = 'mt-1.5 text-sm text-red-700';

  if (isLoadingTrip) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-line border-t-signal" />
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="text-center py-12">
        <h2 className="mb-2 text-xl font-medium text-neutral-950">Trip not found</h2>
        <p className="mb-4 text-sm text-neutral-500">It may have been deleted, or you are no longer on it.</p>
        <Link href="/trips" className="text-sm font-medium text-signal hover:underline">
          Go to My trips
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="max-md:-mb-2 md:space-y-4">
        <Link href={`/trips/${tripId}`} className="hidden items-center gap-1.5 text-sm text-neutral-600 md:inline-flex transition-colors hover:text-neutral-950">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> {trip.name}
        </Link>
        <div>
          <h1 className="hidden font-serif text-4xl text-neutral-950 sm:text-5xl md:block">Edit trip</h1>
          <p className="text-[13px] text-neutral-500 md:mt-2 md:text-sm">Change the details. Changing the dates or place doesn&rsquo;t rewrite an existing plan; generate a new one from the plan page.</p>
        </div>
      </div>

      {/* Form card */}
      <div className="surface p-6 sm:p-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">

          {/* Trip Name */}
          <div>
            <label htmlFor="name" className={labelClass}>Trip name</label>
            <input {...register('name')} type="text" id="name" className={inputClass} />
            {errors.name && <p role="alert" className={errorClass}>{errors.name.message}</p>}
          </div>

          {/* Destination */}
          <div>
            <label htmlFor="destination" className={labelClass}>Destination</label>
            <input {...register('destination')} type="text" id="destination" className={inputClass} />
            {errors.destination && <p role="alert" className={errorClass}>{errors.destination.message}</p>}
          </div>

          {/* Dates */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="start_date" className={labelClass}>Start date</label>
              <input {...register('start_date')} type="date" id="start_date" className={`${inputClass}`} />
              {errors.start_date && <p role="alert" className={errorClass}>{errors.start_date.message}</p>}
            </div>
            <div>
              <label htmlFor="end_date" className={labelClass}>End date</label>
              <input {...register('end_date')} type="date" id="end_date" className={`${inputClass}`} />
              {errors.end_date && <p role="alert" className={errorClass}>{errors.end_date.message}</p>}
            </div>
          </div>

          {/* Status */}
          <div>
            <label htmlFor="status" className={labelClass}>Status</label>
            <select {...register('status')} id="status"
              className={`${inputClass} appearance-none cursor-pointer`}>
              {statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            {phase !== 'upcoming' && (
              <p className="mt-1.5 text-xs text-neutral-500">
                {phase === 'completed' ? 'These dates have passed, so the trip is completed.' : 'The trip is under way on these dates.'}
              </p>
            )}
            {errors.status && <p role="alert" className={errorClass}>{errors.status.message}</p>}
          </div>

          {/* Budget */}
          <div>
            <label htmlFor="budget" className={labelClass}>Budget ({currency})</label>
            <input {...register('budget', { valueAsNumber: true })} type="number" id="budget"
              className={inputClass} min="0" step="any" />
            {errors.budget && <p role="alert" className={errorClass}>{errors.budget.message}</p>}
          </div>

          {/* Description */}
          <div>
            <label htmlFor="description" className={labelClass}>Description</label>
            <textarea {...register('description')} id="description" rows={4}
              className={`${inputClass} resize-none`} />
            {errors.description && <p role="alert" className={errorClass}>{errors.description.message}</p>}
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 border-t border-line pt-6">
            <Link href={`/trips/${tripId}`}
              className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-fog hover:text-neutral-950">
              Cancel
            </Link>
            <button type="submit" disabled={isLoading || updateMutation.isPending}
              className="inline-flex items-center gap-2 rounded-full bg-signal px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-50">
              <Save className="h-4 w-4" aria-hidden="true" />
              {isLoading || updateMutation.isPending ? 'Saving…' : 'Save changes'}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
