'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect } from 'react';
import { MapPin, Crown, Users, PartyPopper } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Trip } from '@/lib/trip-service';
import { formatCurrency } from '@/lib/currency';
import { authService } from '@/lib/auth-service';
import DynamicImage from '@/components/DynamicImage';

interface TripCardProps {
  trip: Trip;
  isOwner?: boolean;
}

const STATUS_LABELS: Record<string, string> = {
  draft:                 'Draft',
  collecting_responses:  'Collecting',
  generating_itinerary:  'Generating',
  completed:             'Completed',
  cancelled:             'Cancelled',
  planning:              'Planning',
  confirmed:             'Confirmed',
};

function statusLabel(s: string) {
  return STATUS_LABELS[s] ?? s;
}

function getCountdown(startDate: string, endDate: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = parseISO(startDate);
  start.setHours(0, 0, 0, 0);
  const end = parseISO(endDate);
  end.setHours(23, 59, 59, 999);
  const daysUntil = Math.round((start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (today > end)         return null;
  if (daysUntil <= 0)      return { label: 'In progress',   style: 'emerald' };
  if (daysUntil === 1)     return { label: 'Tomorrow',     style: 'amber'   };
  if (daysUntil <= 7)      return { label: `In ${daysUntil} days`, style: 'amber' };
  return                          { label: `In ${daysUntil} days`, style: 'neutral' };
}

const countdownStyles: Record<string, string> = {
  emerald: 'text-signal',
  amber:   'text-brass',
  neutral: 'text-neutral-500',
};

export function TripCard({ trip, isOwner }: TripCardProps) {
  const userCurrency = authService.getStoredUser()?.currency_preference || 'USD';
  const displayDestination = trip.destinations?.[0] || trip.destination || 'Unknown';
  const countdown = getCountdown(trip.start_date, trip.end_date);
  const imageUrl: string | undefined = (trip as { image_url?: string }).image_url;
  // Celebrate a completed trip once, not on every visit to the trips list.
  useEffect(() => {
    const key = `confetti-${trip.id}`;
    if (trip.status !== 'completed' || localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
    import('canvas-confetti').then(({ default: confetti }) => {
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#0f5246', '#46c98a', '#e8f6ef', '#ffffff'],
        scalar: 0.9,
        gravity: 1.1,
      });
    });
  }, [trip.id, trip.status]);

  return (
    <Link
      href={`/trips/${trip.id}`}
      className="group block overflow-hidden rounded-3xl border border-line bg-white transition-colors hover:border-neutral-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2"
    >
      {/* Photo with the trip name set over it */}
      <div className="relative isolate h-56 overflow-hidden bg-forest text-white">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt=""
            width={800}
            height={500}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            unoptimized
            loading="lazy"
            className="absolute inset-0 -z-10 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
          />
        ) : (
          <DynamicImage
            title={displayDestination}
            destination=""
            alt=""
            className="absolute inset-0 -z-10 h-full w-full transition-transform duration-700 group-hover:scale-[1.03]"
          />
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest/90 via-forest/25 to-transparent" />

        <div className="flex h-full flex-col justify-between p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium backdrop-blur-md">
              {trip.status === 'completed' && <PartyPopper className="h-3 w-3" />}
              {statusLabel(trip.status)}
            </span>
            {isOwner !== undefined && (
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                isOwner ? 'bg-brass text-white' : 'bg-white/15 backdrop-blur-md'
              }`}>
                {isOwner ? <Crown className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                {isOwner ? 'Owner' : 'Invited'}
              </span>
            )}
          </div>
          <div>
            <p className="flex items-center gap-1 text-sm text-white/80">
              <MapPin className="h-3.5 w-3.5" />
              <span className="capitalize">{displayDestination}</span>
            </p>
            <h3 className="mt-1 line-clamp-2 font-serif text-[1.65rem] leading-tight first-letter:uppercase">
              {trip.name}
            </h3>
          </div>
        </div>
      </div>

      {/* Facts */}
      <div className="flex items-center justify-between gap-3 px-5 py-4 text-sm">
        <span className="figures text-neutral-600">
          {format(parseISO(trip.start_date), 'd MMM')} to {format(parseISO(trip.end_date), 'd MMM yyyy')}
        </span>
        {countdown ? (
          <span className={`whitespace-nowrap text-xs font-medium ${countdownStyles[countdown.style]}`}>
            {countdown.label}
          </span>
        ) : !!trip.budget && (
          <span className="figures whitespace-nowrap text-neutral-900">{formatCurrency(trip.budget, userCurrency)}</span>
        )}
      </div>
    </Link>
  );
}
