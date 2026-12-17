import type { Trip } from '@/lib/trip-service';

/**
 * The one trip order used everywhere (sidebar, dashboard, My trips):
 * trips still ahead or under way first, soonest start first; then past trips,
 * most recent first. Cancelled trips go last.
 */
export function sortTripsSoonest<T extends Pick<Trip, 'start_date' | 'end_date' | 'status'>>(trips: T[], now = new Date()): T[] {
  const today = now.toISOString().slice(0, 10);
  const rank = (t: T) => (t.status === 'cancelled' ? 2 : (t.end_date ?? '').slice(0, 10) < today ? 1 : 0);
  return [...trips].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    return rank(a) === 0
      ? (a.start_date ?? '').localeCompare(b.start_date ?? '')
      : (b.start_date ?? '').localeCompare(a.start_date ?? '');
  });
}
