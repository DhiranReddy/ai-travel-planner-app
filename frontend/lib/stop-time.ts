// Minutes after midnight for a stop's time, so a day's stops sort the same everywhere.
// Clock times ("09:00", "5:30 PM") are exact; words like "Lunch" or "Late afternoon" get their usual hour.
const WORDS: Array<[string, number]> = [
  ['early morning', 420], ['late morning', 660], ['early afternoon', 810], ['late afternoon', 990],
  ['early evening', 1050], ['late evening', 1230],
  ['afternoon', 870], // before "noon", which it contains
  ['sunrise', 360], ['breakfast', 480], ['morning', 570], ['midday', 720], ['noon', 720], ['lunch', 750],
  ['daytime', 780], ['sunset', 1080], ['evening', 1110], ['dinner', 1170], ['night', 1260],
];

export function timeRank(when: string): number {
  const t = (when || '').trim().toLowerCase();
  const m = /^(\d{1,2}):(\d{2})\s*(am|pm)?/.exec(t);
  if (m) {
    let h = Number(m[1]) % (m[3] ? 12 : 24);
    if (m[3] === 'pm') h += 12;
    return h * 60 + Number(m[2]);
  }
  const hit = WORDS.find(([w]) => t.includes(w));
  return hit ? hit[1] : 780;
}
