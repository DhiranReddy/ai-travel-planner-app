import { timeRank } from '@/lib/stop-time';

test('stops sort by clock time and by the usual hour of words', () => {
  const order = ['Breakfast', '08:00', '09:00', '11:00', 'Lunch', '14:00', 'Afternoon', 'Late Afternoon', '5:30 PM', 'Dinner'];
  const shuffled = [...order].reverse();
  expect(shuffled.sort((a, b) => timeRank(a) - timeRank(b))).toEqual(order);
  expect(timeRank('12:15 AM')).toBe(15);
});

test('compact money drops a trailing .0', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { formatCurrencyCompact } = require('@/lib/currency');
  expect(formatCurrencyCompact(50000, 'INR')).toBe('₹50K');
  expect(formatCurrencyCompact(1250, 'USD')).toBe('$1.3K');
});
