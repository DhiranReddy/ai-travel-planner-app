import type { Trip } from '@/lib/trip-service';

/**
 * The four statuses people see and pick. Older trips may still carry the
 * internal workflow values (draft, collecting_responses, generating_itinerary);
 * those read as "Planning".
 */
export const TRIP_STATUS_OPTIONS = ['planning', 'confirmed', 'completed', 'cancelled'] as const;
export type VisibleTripStatus = (typeof TRIP_STATUS_OPTIONS)[number];

export function visibleStatus(status: Trip['status'] | string | undefined): VisibleTripStatus {
  return (TRIP_STATUS_OPTIONS as readonly string[]).includes(status ?? '')
    ? (status as VisibleTripStatus)
    : 'planning';
}

const LABELS: Record<VisibleTripStatus, string> = {
  planning: 'Planning',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function tripStatusLabel(status: Trip['status'] | string | undefined): string {
  return LABELS[visibleStatus(status)];
}

export type TripPhase = 'upcoming' | 'in_progress' | 'completed' | 'cancelled';

/** Calendar-day position of a trip relative to today, in local time. Dates decide; only Cancelled overrides them. */
export function tripPhase(trip: Pick<Trip, 'status' | 'start_date' | 'end_date'>, today: Date = new Date()): TripPhase {
  if (trip.status === 'cancelled') return 'cancelled';
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const parse = (s?: string) => {
    if (!s) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : null;
  };
  const now = day(today);
  const start = parse(trip.start_date);
  const end = parse(trip.end_date) ?? start;
  if (end != null && end < now) return 'completed';
  if (start != null && start <= now) return 'in_progress';
  return 'upcoming';
}

/**
 * What a trip's badge says: dates decide "In progress" and "Completed", so a trip never
 * stays "Planning" after it has happened; before it starts, the status the owner picked.
 */
export function tripBadgeLabel(trip: Pick<Trip, 'status' | 'start_date' | 'end_date'>): string {
  const phase = tripPhase(trip);
  if (phase === 'cancelled') return 'Cancelled';
  if (phase === 'completed') return 'Completed';
  if (phase === 'in_progress') return 'In progress';
  return tripStatusLabel(trip.status === 'completed' ? 'planning' : trip.status);
}
