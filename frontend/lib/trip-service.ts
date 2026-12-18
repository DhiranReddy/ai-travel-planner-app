import apiClient from './api-client';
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
  image_url?: string;
  is_public?: boolean;
  share_token?: string;
  share_settings?: {
    allow_viewing?: boolean;
    allow_downloading?: boolean;
    requires_password?: boolean;
    password?: string;
  };
}

export interface CreateTripData {
  name: string;
  destination: string;
  origin?: string;
  start_date: string;
  end_date: string;
  description?: string;
  budget?: number;
  is_public?: boolean;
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

  async updateTrip(id: string, data: Partial<CreateTripData> | Record<string, unknown>): Promise<Trip> {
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

  async getTripTimeline(tripId: string): Promise<any> {
    try {
      const response = await apiClient.get(`/trips/${tripId}/timeline`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip timeline', { component: 'TripService' }, error);
      throw error;
    }
  }

  async generateShareLink(tripId: string, settings?: any): Promise<any> {
    logger.info('Generating share link', { component: 'TripService', action: 'GENERATE_SHARE_LINK', tripId });
    
    try {
      const response = await apiClient.post<any>(`/trips/${tripId}/share`, settings || {});
      logger.success('Share link generated', { component: 'TripService', tripId });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to generate share link', { component: 'TripService', tripId }, error);
      throw error;
    }
  }

  async updateShareSettings(tripId: string, settings: any): Promise<any> {
    logger.info('Updating share settings', { component: 'TripService', action: 'UPDATE_SHARE_SETTINGS', tripId });
    
    try {
      const response = await apiClient.put<any>(`/trips/${tripId}/share/settings`, settings);
      logger.success('Share settings updated', { component: 'TripService', tripId });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to update share settings', { component: 'TripService', tripId }, error);
      throw error;
    }
  }

  async revokeShareLink(tripId: string): Promise<void> {
    logger.info('Revoking share link', { component: 'TripService', action: 'REVOKE_SHARE_LINK', tripId });
    
    try {
      await apiClient.delete(`/trips/${tripId}/share`);
      logger.success('Share link revoked', { component: 'TripService', tripId });
    } catch (error: any) {
      logger.error('Failed to revoke share link', { component: 'TripService', tripId }, error);
      throw error;
    }
  }

  async getSharedTrip(shareToken: string): Promise<any> {
    logger.info('Fetching shared trip', { component: 'TripService', action: 'GET_SHARED_TRIP' });
    
    try {
      const response = await apiClient.get<any>(`/trips/shared/${shareToken}`);
      logger.success('Shared trip fetched', { component: 'TripService' });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to fetch shared trip', { component: 'TripService' }, error);
      throw error;
    }
  }

  async accessPasswordProtectedTrip(shareToken: string, password: string): Promise<any> {
    try {
      const response = await apiClient.post<any>(`/trips/shared/${shareToken}/access`, { password });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to access password-protected trip', { component: 'TripService' }, error);
      throw error;
    }
  }

  async getBudgetAlerts(tripId: string): Promise<any> {
    logger.info('Fetching budget alerts', { component: 'TripService', action: 'GET_BUDGET_ALERTS', tripId });
    
    try {
      const response = await apiClient.get<any>(`/trips/${tripId}/budget-alerts`);
      logger.success('Budget alerts fetched', { component: 'TripService', tripId });
      return response.data;
    } catch (error: any) {
      logger.error('Failed to fetch budget alerts', { component: 'TripService', tripId }, error);
      throw error;
    }
  }
}

export const tripService = new TripService();
