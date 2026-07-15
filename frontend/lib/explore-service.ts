import apiClient from './api-client';

export interface PublishedItinerary {
  id: string;
  trip_id: string;
  user_id: string;
  user_name: string;
  user_avatar?: string;
  title: string;
  destination: string;
  destinations: string[];
  cover_image_url?: string;
  description?: string;
  daily_schedule: any[];
  duration_days: number;
  budget_estimate?: number;
  currency: string;
  tags: string[];
  likes_count: number;
  saves_count: number;
  views_count: number;
  is_featured: boolean;
  published_at?: string;
  liked_by_me: boolean;
  saved_by_me: boolean;
}

export interface ExploreFeedResponse {
  items: PublishedItinerary[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface ExploreFilters {
  destination?: string;
  min_budget?: number;
  max_budget?: number;
  min_days?: number;
  max_days?: number;
  sort_by?: 'trending' | 'newest' | 'top_rated' | 'budget_low' | 'budget_high';
  page?: number;
  limit?: number;
}

class ExploreService {
  async getFeed(filters: ExploreFilters = {}): Promise<ExploreFeedResponse> {
    const params: Record<string, any> = {};
    if (filters.destination) params.destination = filters.destination;
    if (filters.min_budget != null) params.min_budget = filters.min_budget;
    if (filters.max_budget != null) params.max_budget = filters.max_budget;
    if (filters.min_days != null) params.min_days = filters.min_days;
    if (filters.max_days != null) params.max_days = filters.max_days;
    if (filters.sort_by) params.sort_by = filters.sort_by;
    params.page = filters.page || 1;
    params.limit = filters.limit || 12;

    const response = await apiClient.get<ExploreFeedResponse>('/explore/feed', { params });
    return response.data;
  }

  async getPublishedItinerary(id: string): Promise<PublishedItinerary> {
    const response = await apiClient.get<PublishedItinerary>(`/explore/${id}`);
    return response.data;
  }

  async publish(tripId: string, data: { description?: string; tags?: string[]; cover_image_url?: string }): Promise<PublishedItinerary> {
    const response = await apiClient.post<PublishedItinerary>(`/explore/publish/${tripId}`, data);
    return response.data;
  }

  async toggleLike(id: string): Promise<{ liked: boolean; likes_count: number }> {
    const response = await apiClient.post(`/explore/${id}/like`);
    return response.data;
  }

  async toggleSave(id: string): Promise<{ saved: boolean; saves_count: number }> {
    const response = await apiClient.post(`/explore/${id}/save`);
    return response.data;
  }

  async getSavedItineraries(page = 1, limit = 12): Promise<ExploreFeedResponse> {
    const response = await apiClient.get<ExploreFeedResponse>('/explore/saved/list', {
      params: { page, limit },
    });
    return response.data;
  }

  async cloneItinerary(id: string): Promise<{ trip_id: string; message: string }> {
    const response = await apiClient.post(`/explore/${id}/clone`);
    return response.data;
  }

  async unpublish(id: string): Promise<void> {
    await apiClient.delete(`/explore/${id}`);
  }
}

export const exploreService = new ExploreService();
