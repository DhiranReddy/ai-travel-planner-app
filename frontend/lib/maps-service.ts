import apiClient from './api-client';

export interface TripMapLocation {
  name: string;
  kind: 'destination' | 'activity' | 'restaurant' | 'attraction' | string;
  day?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  map_url?: string | null;
  /** Second line of the marker popup; defaults to the kind and day. */
  detail?: string | null;
}

export interface TripMapResponse {
  trip_id: string;
  trip_name: string;
  has_coordinates: boolean;
  /** Some places are still being looked up; fetch again shortly for more pins. */
  pending?: boolean;
  locations: TripMapLocation[];
}

class MapsService {
  async getTripLocations(tripId: string): Promise<TripMapResponse> {
    const response = await apiClient.get(`/maps/trip/${tripId}/locations`, {
      timeout: 90000,
    });
    return response.data;
  }
}

export const mapsService = new MapsService();
