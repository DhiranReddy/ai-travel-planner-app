import apiClient from './api-client';
import { logger } from './logger';

// Maps API Types
export interface DistanceMatrixRequest {
  origins: string[];
  destinations: string[];
  mode?: 'driving' | 'walking' | 'bicycling' | 'transit';
  /** Trip destination, so stop names are looked up there. */
  context?: string;
}

export interface DirectionsRequest {
  origin: string;
  destination: string;
  mode?: 'driving' | 'walking' | 'bicycling' | 'transit';
  waypoints?: string[];
}

export interface GeocodeRequest {
  address: string;
}

export interface ReverseGeocodeRequest {
  lat: number;
  lng: number;
}

// Places API Types
export interface PlaceSearchRequest {
  query: string;
  location?: string;
  radius?: number;
}

// Weather API Types
export interface WeatherRequest {
  location: string;
  date?: string;
}

class ExternalApiService {
  // Maps APIs
  async getDistanceMatrix(data: DistanceMatrixRequest): Promise<any> {
    try {
      const response = await apiClient.post('/external/maps/distance-matrix', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  async getDirections(data: DirectionsRequest): Promise<any> {
    try {
      const response = await apiClient.post('/external/maps/directions', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  async geocode(data: GeocodeRequest): Promise<any> {
    try {
      const response = await apiClient.post('/external/maps/geocode', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  async reverseGeocode(data: ReverseGeocodeRequest): Promise<any> {
    try {
      const response = await apiClient.post('/external/maps/reverse-geocode', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  // Places APIs
  async searchPlaces(data: PlaceSearchRequest): Promise<any> {
    try {
      const response = await apiClient.post('/external/places/search', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  async getPlaceDetails(placeId: string): Promise<any> {
    try {
      const response = await apiClient.get(`/external/places/${placeId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get place details', { component: 'ExternalApiService' }, error);
      throw error;
    }
  }

  // Weather APIs
  async getCurrentWeather(data: WeatherRequest): Promise<any> {
    try {
      const response = await apiClient.post('/external/weather/current', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  async getWeatherForecast(data: WeatherRequest): Promise<any> {
    try {
      const response = await apiClient.post('/external/weather/forecast', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }
}

export const externalApiService = new ExternalApiService();
