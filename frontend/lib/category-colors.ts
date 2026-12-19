/**
 * One colour per expense / plan category, used by every chart, dot and chip so a category
 * looks the same everywhere. Fixed order, checked for colour-blind separation and 3:1
 * contrast on white (dataviz validate_palette.js). "Other" is the neutral fallback.
 */
export const CATEGORY_HEX: Record<string, string> = {
  accommodation: '#2370cd',
  transportation: '#d06a24',
  food: '#00957a',
  activities: '#6a4ce2',
  shopping: '#d65a8c',
  entertainment: '#8f7a12',
  other: '#8a8f8c',
};

export function categoryHex(category?: string | null): string {
  return CATEGORY_HEX[(category || '').toLowerCase()] ?? CATEGORY_HEX.other;
}

/** A tinted chip: the text stays in the ink colour (identity comes from the dot). */
export function categoryChipStyle(category?: string | null): React.CSSProperties {
  const hex = categoryHex(category);
  return { backgroundColor: `${hex}14`, borderColor: `${hex}40` };
}
