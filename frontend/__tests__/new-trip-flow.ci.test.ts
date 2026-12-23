import { answerKey, cleanAnswers, flowProgress, hasAnswer, localToday, suggestTripName, tripLengthDays } from '@/lib/new-trip-flow';
import type { Question } from '@/lib/questionnaire-service';

describe('new trip flow', () => {
  it('counts trip days including both ends, and only for sensible dates', () => {
    expect(tripLengthDays('2027-01-20', '2027-01-24')).toBe(5);
    expect(tripLengthDays('2027-01-20', '2027-01-20')).toBe(1);
    expect(tripLengthDays('2027-01-24', '2027-01-20')).toBeNull();
    expect(tripLengthDays('2027-01-20', '')).toBeNull();
  });

  it('suggests a name from the first part of the destination', () => {
    expect(suggestTripName('Goa, India')).toBe('Trip to Goa');
    expect(suggestTripName('  ')).toBe('');
  });

  it('keys answers like the questionnaire page does', () => {
    const q = { id: 'q1' } as Question;
    expect(answerKey(q, 3)).toBe('q1');
    expect(answerKey({ id: '' } as Question, 3)).toBe('3');
  });

  it('treats blank text and empty picks as unanswered and drops them', () => {
    expect(hasAnswer('  ')).toBe(false);
    expect(hasAnswer([])).toBe(false);
    expect(hasAnswer(0)).toBe(true);
    expect(cleanAnswers({ a: ' Veg ', b: '', c: [], d: ['Food'], e: undefined })).toEqual({ a: 'Veg', d: ['Food'] });
  });

  it('moves the progress bar from the first screen to full on the last', () => {
    expect(flowProgress(0, 8)).toBeCloseTo(1 / 12);
    expect(flowProgress(11, 8)).toBe(1);
  });

  it('formats today as a local date for date inputs', () => {
    expect(localToday(new Date(2027, 0, 5))).toBe('2027-01-05');
  });
});
