import { parseTimestamp } from '@/lib/utils';

describe('parseTimestamp', () => {
  it('reads zone-less server timestamps as UTC and keeps explicit offsets', () => {
    expect(parseTimestamp('2026-12-09T12:48:40').toISOString()).toBe('2026-12-09T12:48:40.000Z');
    expect(parseTimestamp('2026-12-09T12:48:40.071000').toISOString()).toBe('2026-12-09T12:48:40.071Z');
    expect(parseTimestamp('2026-12-09T12:48:40Z').toISOString()).toBe('2026-12-09T12:48:40.000Z');
    expect(parseTimestamp('2026-12-09T18:18:40+05:30').toISOString()).toBe('2026-12-09T12:48:40.000Z');
  });
});
