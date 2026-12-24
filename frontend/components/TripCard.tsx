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
import { tripBadgeLabel } from '@/lib/trip-status';

interface TripCardProps {
  trip: Trip;
  isOwner?: boolean;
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
      className="group block overflow-hidden surface max-md:rounded-[22px] max-md:shadow-[0_12px_28px_-14px_rgba(17,17,17,0.45)] max-md:active:scale-[0.99] transition-[border-color,box-shadow,transform] duration-300 ease-out hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-[0_18px_40px_-24px_rgba(11,46,40,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2"
    >
      {/* Photo with the trip name set over it */}
      <div className="relative isolate h-[220px] overflow-hidden bg-forest text-white sm:h-56">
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
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/20 to-transparent md:from-forest/90 md:via-forest/25" />

        <div className="flex h-full flex-col justify-between p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-xs font-[600] backdrop-blur-md">
              {trip.status === 'completed' && <PartyPopper className="h-3 w-3" />}
              <span className="md:hidden">{countdown?.label ?? tripBadgeLabel(trip)}</span>
              <span className="hidden md:inline">{tripBadgeLabel(trip)}</span>
            </span>
            {isOwner !== undefined && (
              <span className={`items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                isOwner ? 'hidden bg-brass text-white md:inline-flex' : 'inline-flex bg-white/15 backdrop-blur-md'
              }`}>
                {isOwner ? <Crown className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                {isOwner ? 'Owner' : 'Invited'}
              </span>
            )}
          </div>
          <div>
            <h3 className="line-clamp-2 font-serif text-[26px] leading-[1.15] md:text-[1.65rem] md:leading-tight">
              {trip.name}
            </h3>
            <p className="mt-1 flex min-w-0 items-center gap-1 text-[15px] text-white/80 md:text-sm">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{displayDestination}<span className="md:hidden"> · {format(parseISO(trip.start_date), 'd MMM')} – {format(parseISO(trip.end_date), 'd MMM')}</span></span>
            </p>
          </div>
        </div>
      </div>

      {/* Facts */}
      <div className="hidden items-center justify-between gap-3 px-5 py-4 text-sm md:flex">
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
