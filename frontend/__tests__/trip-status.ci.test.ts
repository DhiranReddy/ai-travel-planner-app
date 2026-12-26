import { tripBadgeLabel, tripPhase } from '@/lib/trip-status';

const today = new Date(2026, 11, 26);

test('dates decide the phase; only cancelled overrides them', () => {
  expect(tripPhase({ status: 'planning', start_date: '2026-12-24', end_date: '2026-12-27' }, today)).toBe('in_progress');
  expect(tripPhase({ status: 'planning', start_date: '2026-12-01', end_date: '2026-12-05' }, today)).toBe('completed');
  expect(tripPhase({ status: 'completed', start_date: '2027-01-10', end_date: '2027-01-12' }, today)).toBe('upcoming');
  expect(tripPhase({ status: 'cancelled', start_date: '2026-12-01', end_date: '2026-12-05' }, today)).toBe('cancelled');
  expect(tripBadgeLabel({ status: 'confirmed', start_date: '2027-01-10', end_date: '2027-01-12' })).toBe('Confirmed');
});
