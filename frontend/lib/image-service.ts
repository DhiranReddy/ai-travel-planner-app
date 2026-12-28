import apiClient from './api-client';

export interface ImageResult {
  url: string;
  cached: boolean;
}

class ImageService {
  /**
   * Fetch a contextually relevant image URL for the given query.
   * The backend resolves it from Wikipedia or Wikimedia Commons and caches it for 7 days.
   */
  async getImage(query: string, stop?: { place: string; near: string }): Promise<ImageResult> {
    // With a stop, the backend only accepts a photo of that stop, never the city's.
    const response = await apiClient.get<ImageResult>('/external/image', {
      params: stop ? { q: query, place: stop.place, near: stop.near } : { q: query },
    });
    return response.data;
  }

  /**
   * Build a search query from an activity title and destination.
   * Keeps it short so Unsplash returns relevant photos.
   */
  buildQuery(activityTitle: string, destination: string): string {
    // Strip leading time prefixes like "09:00 - " or "Morning:"
    const cleaned = activityTitle
      .replace(/^\d{1,2}:\d{2}\s*[-–]\s*/, '')
      .replace(/^(morning|afternoon|evening|night)\s*:\s*/i, '')
      .trim();

    // A destination's own photo: same query everywhere (trip header, Explore, Saved), so one
    // place gets one cover instead of "Jaipur, Rajasthan Jaipur, Rajasthan" finding a desert.
    const dest = destination.trim();
    if (!dest || cleaned.toLowerCase() === dest.toLowerCase()) return cleaned;

    // Take at most the first 4 words + the destination
    const words = cleaned.split(/\s+/).slice(0, 4).join(' ');
    return `${words} ${dest}`.trim();
  }
}

export const imageService = new ImageService();

/**
 * A Wikimedia thumbnail at the width a card actually draws, instead of the 1280px the API
 * returns (a 500px one is about a fifth of the bytes). Only Wikimedia's standard thumbnail
 * widths are used, since other widths can be refused; other URLs are returned unchanged.
 */
export function sizedImageUrl(url: string, width: 500 | 960): string {
  const match = /\/thumb\/.+\/(\d+)px-[^/?]+(\?.*)?$/.exec(url);
  if (!match || Number(match[1]) <= width) return url;
  return url.replace(/\/(\d+)px-([^/?]+)(\?.*)?$/, `/${width}px-$2`);
}
