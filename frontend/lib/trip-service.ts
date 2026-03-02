import apiClient, { handleApiError } from './api-client';
import { logger } from './logger';

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destinations: string[];
  destination?: string; // For backward compatibility
  start_date: string;
  end_date: string;
  description?: string;
  budget?: number;
  status: 'draft' | 'collecting_responses' | 'generating_itinerary' | 'completed' | 'planning' | 'confirmed' | 'cancelled';
  owner_id: string;
  owner_email: string;
  created_at: string;
  updated_at: string;
}

export interface CreateTripData {
  name: string;
  destination: string;
  start_date: string;
  end_date: string;
  description?: string;
  budget?: number;
}

class TripService {
  async getTrips(): Promise<Trip[]> {
    logger.info('Fetching trips', { component: 'TripService', action: 'GET_TRIPS' });
    
    try {
      const response = await apiClient.get<Trip[]>('/trips');
      logger.success(`Fetched ${response.data.length} trips`, { component: 'TripService' });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to fetch trips', { component: 'TripService' }, error);
      throw error;
    }
  }

  async getTrip(id: string): Promise<Trip> {
    logger.info('Fetching trip', { component: 'TripService', action: 'GET_TRIP', tripId: id });
    
    try {
      const response = await apiClient.get<Trip>(`/trips/${id}`);
      logger.success('Trip fetched', { component: 'TripService', tripId: id });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to fetch trip', { component: 'TripService', tripId: id }, error);
      throw error;
    }
  }

  async createTrip(data: CreateTripData): Promise<Trip> {
    logger.info('Creating trip', { component: 'TripService', action: 'CREATE_TRIP' }, data);
    
    try {
      const response = await apiClient.post<Trip>('/trips', data);
      logger.success('Trip created', { component: 'TripService', tripId: response.data.id });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to create trip', { component: 'TripService' }, error);
      throw error;
    }
  }

  async updateTrip(id: string, data: Partial<CreateTripData>): Promise<Trip> {
    logger.info('Updating trip', { component: 'TripService', action: 'UPDATE_TRIP', tripId: id }, data);
    
    try {
      const response = await apiClient.put<Trip>(`/trips/${id}`, data);
      logger.success('Trip updated', { component: 'TripService', tripId: id });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to update trip', { component: 'TripService', tripId: id }, error);
      throw error;
    }
  }

  async deleteTrip(id: string): Promise<void> {
    logger.info('Deleting trip', { component: 'TripService', action: 'DELETE_TRIP', tripId: id });
    
    try {
      await apiClient.delete(`/trips/${id}`);
      logger.success('Trip deleted', { component: 'TripService', tripId: id });
    } catch (error: any) {
      logger.error('Failed to delete trip', { component: 'TripService', tripId: id }, error);
      throw error;
    }
  }

  async duplicateTrip(id: string): Promise<Trip> {
    logger.info('Duplicating trip', { component: 'TripService', action: 'DUPLICATE_TRIP', tripId: id });
    try {
      const response = await apiClient.post<Trip>(`/trips/${id}/duplicate`);
      logger.success('Trip duplicated', { component: 'TripService', tripId: response.data.id });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to duplicate trip', { component: 'TripService', tripId: id }, error);
      throw error;
    }
  }
}

export const tripService = new TripService();
