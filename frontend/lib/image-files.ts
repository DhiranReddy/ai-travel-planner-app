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
