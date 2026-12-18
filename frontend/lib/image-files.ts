/**
 * Photo picking helpers. iPhone photos are HEIC; Chrome and Firefox often give those files
 * an empty type, so they are recognised by name as well. The server converts them to JPEG.
 */
const HEIC_NAME = /\.(heic|heif)$/i;

/** `accept` value for photo inputs: any image, plus HEIC, which some pickers hide otherwise. */
export const PHOTO_ACCEPT = 'image/*,.heic,.heif';

export function isHeic(file: File): boolean {
  return /^image\/hei[cf]/i.test(file.type) || HEIC_NAME.test(file.name);
}

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || HEIC_NAME.test(file.name);
}

/** Matches GRACE_DAYS in backend/services/photo_rules.py. */
export const PHOTO_GRACE_DAYS = 3;

/** The first day photos and stamps can be added to a trip (a few days before it starts). */
export function photosOpenOn(startDate: string): Date {
  const [y, m, d] = startDate.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d - PHOTO_GRACE_DAYS);
}

export function canAddTripPhotos(startDate: string | undefined, today = new Date()): boolean {
  if (!startDate) return true;
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return startOfToday >= photosOpenOn(startDate);
}
