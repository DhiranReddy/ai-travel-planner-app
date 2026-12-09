import { equalSplit, splitMatchesTotal } from '@/lib/expense-split';

describe('equalSplit', () => {
  it('splits into cents that add up to the total', () => {
    const shares = equalSplit(100, ['a', 'b', 'c']);
    expect(shares.map((s) => s.amount)).toEqual([33.34, 33.33, 33.33]);
    expect(splitMatchesTotal(100, shares)).toBe(true);
  });

  it('handles no participants and zero totals', () => {
    expect(equalSplit(50, [])).toEqual([]);
    expect(equalSplit(0, ['a']).map((s) => s.amount)).toEqual([0]);
  });

  it('detects manual splits that do not match the total', () => {
    expect(splitMatchesTotal(10, [{ participant_id: 'a', amount: 4 }, { participant_id: 'b', amount: 5 }])).toBe(false);
    expect(splitMatchesTotal(0.3, [{ participant_id: 'a', amount: 0.1 }, { participant_id: 'b', amount: 0.2 }])).toBe(true);
  });
});
