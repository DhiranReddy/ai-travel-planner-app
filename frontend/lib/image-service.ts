import apiClient from './api-client';

export interface ImageResult {
  url: string;
  cached: boolean;
}

class ImageService {
  /**
   * Fetch a contextually relevant image URL for the given query.
   * The backend resolves it from Unsplash and caches it in MongoDB for 7 days.
   */
  async getImage(query: string): Promise<ImageResult> {
    const response = await apiClient.get<ImageResult>('/external/image', {
      params: { q: query },
      timeout: 30000,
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

    // Take at most the first 4 words + the destination
    const words = cleaned.split(/\s+/).slice(0, 4).join(' ');
    return `${words} ${destination}`.trim();
  }
}

export const imageService = new ImageService();
