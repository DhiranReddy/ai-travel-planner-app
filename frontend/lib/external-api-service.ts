import apiClient from './api-client';
import { logger } from './logger';

// Maps API Types
export interface DistanceMatrixRequest {
  origins: string[];
  destinations: string[];
  mode?: 'driving' | 'walking' | 'bicycling' | 'transit';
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

// Pricing API Types
export interface FlightEstimateRequest {
  origin: string;
  destination: string;
  departure_date: string;
  return_date?: string;
  passengers?: number;
}

export interface HotelEstimateRequest {
  location: string;
  check_in: string;
  check_out: string;
  guests?: number;
}

export interface CarRentalEstimateRequest {
  location: string;
  pickup_date: string;
  dropoff_date: string;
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

  // Pricing APIs
  async estimateFlight(data: FlightEstimateRequest): Promise<any> {
    try {
      const response = await apiClient.post('/external/pricing/flight-estimate', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  async estimateHotel(data: HotelEstimateRequest): Promise<any> {
    try {
      const response = await apiClient.post('/external/pricing/hotel-estimate', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }

  async estimateCarRental(data: CarRentalEstimateRequest): Promise<any> {
    try {
      const response = await apiClient.post('/external/pricing/car-rental-estimate', data);
      return response.data;
    } catch (error) {
      logger.error('API request failed', { component: 'Service' }, error);
      throw error;
    }
  }
}

export const externalApiService = new ExternalApiService();
