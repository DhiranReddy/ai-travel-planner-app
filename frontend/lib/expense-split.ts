export interface SplitShare {
  participant_id: string;
  amount: number;
}

/** Split `total` equally across participants in whole cents; the first shares absorb leftover cents. */
export function equalSplit(total: number, participantIds: string[]): SplitShare[] {
  const count = participantIds.length;
  if (count === 0) return [];
  const cents = Math.round((total || 0) * 100);
  const base = Math.floor(cents / count);
  const remainder = cents - base * count;
  return participantIds.map((participant_id, index) => ({
    participant_id,
    amount: (base + (index < remainder ? 1 : 0)) / 100,
  }));
}

/** True when the shares add up to the total, to the cent. */
export function splitMatchesTotal(total: number, shares: SplitShare[]): boolean {
  const sumCents = shares.reduce((sum, share) => sum + Math.round(share.amount * 100), 0);
  return sumCents === Math.round((total || 0) * 100);
}
