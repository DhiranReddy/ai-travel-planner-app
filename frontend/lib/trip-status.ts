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
