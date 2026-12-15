'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tripService } from '@/lib/trip-service';
import { authService } from '@/lib/auth-service';
import { logger } from '@/lib/logger';
import { ArrowLeft, Save } from 'lucide-react';
import Link from 'next/link';

const tripSchema = z.object({
  name: z.string().min(3, 'Trip name must be at least 3 characters'),
  destination: z.string().min(2, 'Destination is required'),
  start_date: z.string().min(1, 'Start date is required'),
  end_date: z.string().min(1, 'End date is required'),
  description: z.string().optional(),
  // An empty number input gives NaN; treat it as "no budget" (null clears it on the server).
  budget: z.preprocess((v) => (typeof v === 'number' && Number.isNaN(v) ? null : v), z.number().min(0).nullable().optional()),
  status: z.enum(['planning', 'confirmed', 'completed', 'cancelled']),
}).refine((data) => new Date(data.end_date) >= new Date(data.start_date), {
  message: 'End date must be after start date',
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

  const { data: me } = useQuery({ queryKey: ['me'], queryFn: () => authService.getCurrentUser() });
  const currency = (me?.currency_preference || 'USD').toUpperCase();

  const {
    register,
    handleSubmit,
    formState: { errors, dirtyFields },
    reset,
  } = useForm<TripFormData>({
    resolver: zodResolver(tripSchema),
  });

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

  const updateMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) => tripService.updateTrip(tripId, data),
    onSuccess: (updatedTrip) => {
      queryClient.invalidateQueries({ queryKey: ['trips'] });
      queryClient.invalidateQueries({ queryKey: ['trip', tripId] });
      toast.success('Trip updated successfully!');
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
    'w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl text-neutral-900 placeholder-neutral-600 text-sm focus:outline-none focus:border-neutral-500 transition-colors';
  const labelClass = 'block text-xs font-medium text-neutral-500 mb-2 uppercase tracking-wide';
  const errorClass = 'mt-1.5 text-xs text-red-600';

  if (isLoadingTrip) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-100 border-t-white" />
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold text-neutral-900 mb-2">Trip Not Found</h2>
        <Link href="/trips" className="text-sm text-neutral-500 hover:text-neutral-900 transition-colors">
          ← Back to Trips
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href={`/trips/${tripId}`} className="p-2 hover:bg-white rounded-xl transition-colors">
          <ArrowLeft className="w-5 h-5 text-neutral-500" />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">Edit Trip</h1>
          <p className="text-sm text-neutral-500 mt-0.5">Update your trip details</p>
        </div>
      </div>

      {/* Form card */}
      <div className="bg-white border border-neutral-100 rounded-2xl p-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">

          {/* Trip Name */}
          <div>
            <label htmlFor="name" className={labelClass}>Trip Name *</label>
            <input {...register('name')} type="text" id="name" className={inputClass} />
            {errors.name && <p className={errorClass}>{errors.name.message}</p>}
          </div>

          {/* Destination */}
          <div>
            <label htmlFor="destination" className={labelClass}>Destination *</label>
            <input {...register('destination')} type="text" id="destination" className={inputClass} />
            {errors.destination && <p className={errorClass}>{errors.destination.message}</p>}
          </div>

          {/* Dates */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="start_date" className={labelClass}>Start Date *</label>
              <input {...register('start_date')} type="date" id="start_date" className={`${inputClass} [color-scheme:dark]`} />
              {errors.start_date && <p className={errorClass}>{errors.start_date.message}</p>}
            </div>
            <div>
              <label htmlFor="end_date" className={labelClass}>End Date *</label>
              <input {...register('end_date')} type="date" id="end_date" className={`${inputClass} [color-scheme:dark]`} />
              {errors.end_date && <p className={errorClass}>{errors.end_date.message}</p>}
            </div>
          </div>

          {/* Status */}
          <div>
            <label htmlFor="status" className={labelClass}>Status *</label>
            <select {...register('status')} id="status"
              className={`${inputClass} appearance-none cursor-pointer`}>
              <option value="planning">Planning</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
            {errors.status && <p className={errorClass}>{errors.status.message}</p>}
          </div>

          {/* Budget */}
          <div>
            <label htmlFor="budget" className={labelClass}>Budget ({currency})</label>
            <input {...register('budget', { valueAsNumber: true })} type="number" id="budget"
              className={inputClass} min="0" step="100" />
            {errors.budget && <p className={errorClass}>{errors.budget.message}</p>}
          </div>

          {/* Description */}
          <div>
            <label htmlFor="description" className={labelClass}>Description</label>
            <textarea {...register('description')} id="description" rows={4}
              className={`${inputClass} resize-none`} />
            {errors.description && <p className={errorClass}>{errors.description.message}</p>}
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <Link href={`/trips/${tripId}`}
              className="px-5 py-2.5 border border-neutral-200 text-neutral-500 rounded-full text-sm font-medium hover:bg-white hover:text-neutral-900 transition-colors">
              Cancel
            </Link>
            <button type="submit" disabled={isLoading || updateMutation.isPending}
              className="inline-flex items-center gap-2 bg-white text-neutral-900 border border-neutral-200 px-6 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
              <Save className="w-4 h-4" />
              {isLoading || updateMutation.isPending ? 'Saving…' : 'Save Changes'}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
