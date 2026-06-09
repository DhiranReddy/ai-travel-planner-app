'use client';

import Link from 'next/link';
import { MapPin, Calendar, Crown, Users } from 'lucide-react';
import { format } from 'date-fns';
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
  // legacy / frontend-only
  planning:              'bg-stone-100 text-stone-700 border-stone-200',
  confirmed:             'bg-emerald-50 text-emerald-700 border-emerald-100',
  // real backend statuses
  draft:                 'bg-stone-100 text-stone-600 border-stone-200',
  collecting_responses:  'bg-sky-50 text-sky-700 border-sky-100',
  generating_itinerary:  'bg-amber-50 text-amber-800 border-amber-100',
  completed:             'bg-emerald-50 text-emerald-700 border-emerald-100',
  cancelled:             'bg-red-50 text-red-700 border-red-100',
};

function getCountdown(startDate: string, endDate: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(23, 59, 59, 999);
  const daysUntil = Math.round((start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (today > end)         return null;
  if (daysUntil <= 0)      return { label: 'In progress',   style: 'emerald' };
  if (daysUntil === 1)     return { label: 'Tomorrow!',     style: 'amber'   };
  if (daysUntil <= 7)      return { label: `In ${daysUntil} days`, style: 'amber' };
  if (daysUntil <= 30)     return { label: `In ${daysUntil} days`, style: 'neutral' };
  return                          { label: `In ${daysUntil} days`, style: 'neutral' };
}

const countdownStyles: Record<string, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  amber:   'bg-amber-50 text-amber-800 border-amber-100',
  neutral: 'bg-stone-100 text-stone-600 border-stone-200',
};

export function TripCard({ trip, isOwner }: TripCardProps) {
  const userCurrency = authService.getStoredUser()?.currency_preference || 'USD';
  // Get the destination to display (support both old and new format)
  const displayDestination = trip.destinations?.[0] || trip.destination || 'Unknown';
  const countdown = getCountdown(trip.start_date, trip.end_date);
  
  return (
    <Link
      href={`/trips/${trip.id}`}
      className="bg-[#fbf7ef] rounded-2xl border border-stone-200 hover:border-stone-300 transition-all duration-300 overflow-hidden group shadow-[0_14px_40px_rgba(87,72,53,0.08)] hover:-translate-y-1 hover:shadow-[0_20px_50px_rgba(87,72,53,0.12)]"
    >
      <div className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-stone-950 group-hover:text-amber-900 transition-colors mb-1 line-clamp-1">
              {trip.name}
            </h3>
            <div className="flex items-center gap-1.5 text-sm text-stone-500">
              <MapPin className="w-3.5 h-3.5" />
              <span className="truncate">{displayDestination}</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5 ml-2 flex-shrink-0">
            <span className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border ${statusColors[trip.status] ?? 'bg-stone-100 text-stone-600 border-stone-200'}`}>
              {statusLabel(trip.status)}
            </span>
            {countdown && (
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap border ${countdownStyles[countdown.style]}`}>
                {countdown.label}
              </span>
            )}
            {isOwner !== undefined && (
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold whitespace-nowrap border ${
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
        
        <div className="flex items-center gap-1.5 text-sm text-stone-500 mb-3">
          <Calendar className="w-3.5 h-3.5" />
          <span>
            {format(new Date(trip.start_date), 'MMM dd')} - {format(new Date(trip.end_date), 'MMM dd, yyyy')}
          </span>
        </div>
        
        {trip.description && (
          <p className="text-sm text-stone-500 line-clamp-2 mb-3">{trip.description}</p>
        )}
        
        {trip.budget && (
          <div className="pt-3 border-t border-stone-200">
            <span className="text-xs text-stone-500">
              Budget: <span className="text-stone-800 font-medium">{formatCurrency(trip.budget, userCurrency)}</span>
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
