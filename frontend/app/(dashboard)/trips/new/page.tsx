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
import { ArrowLeft, Save } from 'lucide-react';
import Link from 'next/link';

const tripSchema = z.object({
  name: z.string().min(3, 'Trip name must be at least 3 characters'),
  destination: z.string().min(2, 'Destination is required'),
  start_date: z.string().min(1, 'Start date is required'),
  end_date: z.string().min(1, 'End date is required'),
  description: z.string().optional(),
  budget: z.number().min(0).optional(),
}).refine((data) => new Date(data.end_date) >= new Date(data.start_date), {
  message: 'End date must be after start date',
  path: ['end_date'],
});

type TripFormData = z.infer<typeof tripSchema>;

export default function NewTripPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [userCurrency, setUserCurrency] = useState('USD');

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
    formState: { errors },
  } = useForm<TripFormData>({
    resolver: zodResolver(tripSchema),
  });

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
    'w-full px-4 py-3 bg-neutral-800 border border-neutral-700 rounded-xl text-white placeholder-neutral-600 text-sm focus:outline-none focus:border-neutral-500 transition-colors';
  const labelClass = 'block text-xs font-medium text-neutral-400 mb-2 uppercase tracking-wide';
  const errorClass = 'mt-1.5 text-xs text-red-400';

  return (
    <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/trips" className="p-2 hover:bg-neutral-800 rounded-xl transition-colors">
          <ArrowLeft className="w-5 h-5 text-neutral-400" />
        </Link>
        <div>
          <h1 className="text-2xl font-semibold text-white">Create New Trip</h1>
          <p className="text-sm text-neutral-500 mt-0.5">Plan your next adventure</p>
        </div>
      </div>

      {/* Form card */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">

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
                className={`${inputClass} [color-scheme:dark]`}
              />
              {errors.start_date && <p className={errorClass}>{errors.start_date.message}</p>}
            </div>
            <div>
              <label htmlFor="end_date" className={labelClass}>End Date *</label>
              <input
                {...register('end_date')}
                type="date"
                id="end_date"
                className={`${inputClass} [color-scheme:dark]`}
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
            <p className="mt-1.5 text-xs text-neutral-600">Using your preferred currency from settings</p>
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
          <div className="flex justify-end gap-3 pt-2">
            <Link
              href="/trips"
              className="px-5 py-2.5 border border-neutral-700 text-neutral-400 rounded-full text-sm font-medium hover:bg-neutral-800 hover:text-white transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-2 bg-white text-black px-6 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              {isLoading ? 'Creating…' : 'Create Trip'}
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
