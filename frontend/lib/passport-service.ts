import apiClient from './api-client';

export interface PassportStamp {
  id: string;
  user_id?: string;
  trip_id?: string;
  file_id?: string;
  image_url?: string; // omitted from shared passports
  latitude: number;
  longitude: number;
  location_name?: string;
  city?: string;
  country?: string;
  date_taken?: string;
  verified: boolean;
  /** Taken at the owner's hometown: kept, but not counted as travel. */
  is_home?: boolean;
  created_at?: string;
}

export interface PassportHometown {
  label?: string;
  country?: string;
  verified: boolean;
}

export interface DigitalPassport {
  id: string;
  user_id?: string;
  user_name: string;
  user_avatar?: string;
  total_countries: number;
  total_cities: number;
  total_trips: number;
  total_stamps: number;
  countries_visited: string[];
  cities_visited: string[];
  /** The account's join date; the passport's own created_at is when it was first opened. */
  member_since?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PassportCardData {
  passport: DigitalPassport;
  stamps: PassportStamp[];
  share_url?: string;
  share_enabled?: boolean;
  hometown?: PassportHometown | null;
}

class PassportService {
  async getPassport(): Promise<DigitalPassport> {
    const response = await apiClient.get<DigitalPassport>('/passport');
    return response.data;
  }

  async getPassportCard(): Promise<PassportCardData> {
    const response = await apiClient.get<PassportCardData>('/passport/card');
    return response.data;
  }

  async uploadStamp(tripId: string, file: File): Promise<PassportStamp> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post<PassportStamp>(`/passport/stamp/${tripId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  }

  async getStamps(tripId?: string, page = 1, limit = 20): Promise<{ items: PassportStamp[]; total: number }> {
    const params: Record<string, any> = { page, limit };
    if (tripId) params.trip_id = tripId;
    const response = await apiClient.get('/passport/stamps', { params });
    return response.data;
  }

  async deleteStamp(stampId: string): Promise<void> {
    await apiClient.delete(`/passport/stamps/${stampId}`);
  }

  async createShareLink(): Promise<{ share_token: string }> {
    const response = await apiClient.post<{ share_token: string }>('/passport/share-link');
    return response.data;
  }

  async revokeShareLink(): Promise<void> {
    await apiClient.delete('/passport/share-link');
  }

  async getSharedPassport(shareToken: string): Promise<PassportCardData> {
    const response = await apiClient.get<PassportCardData>(`/passport/share/${shareToken}`);
    return response.data;
  }
}

export const passportService = new PassportService();
