'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { MapPin, Calendar, Crown, Users, PartyPopper } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Trip } from '@/lib/trip-service';
import { formatCurrency } from '@/lib/currency';
import { authService } from '@/lib/auth-service';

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

const statusColors: Record<string, string> = {
  planning:              'bg-neutral-100 text-neutral-700 border-neutral-200',
  confirmed:             'bg-emerald-50 text-emerald-700 border-emerald-100',
  draft:                 'bg-neutral-100 text-neutral-600 border-neutral-200',
  collecting_responses:  'bg-sky-50 text-sky-700 border-sky-100',
  generating_itinerary:  'bg-amber-50 text-amber-800 border-amber-100',
  completed:             'bg-emerald-50 text-emerald-700 border-emerald-100',
  cancelled:             'bg-red-50 text-red-700 border-red-100',
};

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
  if (daysUntil === 1)     return { label: 'Tomorrow!',     style: 'amber'   };
  if (daysUntil <= 7)      return { label: `In ${daysUntil} days`, style: 'amber' };
  return                          { label: `In ${daysUntil} days`, style: 'neutral' };
}

const countdownStyles: Record<string, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  amber:   'bg-amber-50 text-amber-800 border-amber-100',
  neutral: 'bg-neutral-100 text-neutral-600 border-neutral-200',
};

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80';

export function TripCard({ trip, isOwner }: TripCardProps) {
  const userCurrency = authService.getStoredUser()?.currency_preference || 'USD';
  const displayDestination = trip.destinations?.[0] || trip.destination || 'Unknown';
  const countdown = getCountdown(trip.start_date, trip.end_date);
  const heroImage = (trip as any).image_url || FALLBACK_IMAGE;
  const confettiFired = useRef(false);

  // Fire confetti once when a completed trip card mounts
  useEffect(() => {
    if (trip.status === 'completed' && !confettiFired.current) {
      confettiFired.current = true;
      import('canvas-confetti').then(({ default: confetti }) => {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#C05C38', '#E9C38B', '#2E1E12', '#ffffff', '#F5A623'],
          scalar: 0.9,
          gravity: 1.1,
        });
      });
    }
  }, [trip.status]);

  return (
    <Link
      href={`/trips/${trip.id}`}
      className="bg-white rounded-2xl border border-neutral-100 hover:border-neutral-200 transition-all duration-300 overflow-hidden group shadow-[0_4px_20px_rgba(87,72,53,0.04)] hover:-translate-y-1 hover:shadow-lg"
    >
      {/* Thumbnail */}
      <div className="relative h-40 overflow-hidden bg-neutral-100">
        <Image
          src={heroImage}
          alt={trip.name}
          width={800}
          height={400}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          unoptimized
          loading="lazy"
          className="w-full h-full object-cover transition duration-300 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
        {/* Destination overlay */}
        <div className="absolute bottom-3 left-3">
          <div className="flex items-center gap-1 text-white text-xs font-medium">
            <MapPin className="w-3 h-3" />
            <span>{displayDestination}</span>
          </div>
        </div>
        {/* Status badge */}
        <div className="absolute top-3 right-3">
          <span className={`px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap border ${statusColors[trip.status] ?? 'bg-neutral-100 text-neutral-600 border-neutral-200'}`}>
            {trip.status === 'completed' && <PartyPopper className="inline w-3 h-3 mr-1 -mt-0.5" />}
            {statusLabel(trip.status)}
          </span>
        </div>
      </div>

      {/* Card body */}
      <div className="p-5">
        <div className="flex items-start justify-between mb-3">
          <h3 className="text-base font-semibold text-neutral-950 group-hover:text-ink transition-colors line-clamp-1 flex-1 pr-2">
            {trip.name}
          </h3>
          <div className="flex flex-col items-end gap-1 flex-shrink-0">
            {countdown && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap border ${countdownStyles[countdown.style]}`}>
                {countdown.label}
              </span>
            )}
            {isOwner !== undefined && (
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap border ${
                isOwner
                  ? 'bg-amber-50 text-amber-800 border-amber-100'
                  : 'bg-sky-50 text-sky-700 border-sky-100'
              }`}>
                {isOwner ? <Crown className="w-2.5 h-2.5" /> : <Users className="w-2.5 h-2.5" />}
                {isOwner ? 'Owner' : 'Invited'}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-sm text-neutral-500 mb-3">
          <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
          <span className="text-xs">
            {format(parseISO(trip.start_date), 'MMM dd')} – {format(parseISO(trip.end_date), 'MMM dd, yyyy')}
          </span>
        </div>

        {trip.description && (
          <p className="text-xs text-neutral-500 line-clamp-2 mb-3">{trip.description}</p>
        )}

        {trip.budget && (
          <div className="pt-3 border-t border-neutral-100">
            <span className="text-xs text-neutral-500">
              Budget: <span className="text-neutral-800 font-semibold">{formatCurrency(trip.budget, userCurrency)}</span>
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}

