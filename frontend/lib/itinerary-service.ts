import apiClient from './api-client';
import { logger } from './logger';

export interface ItineraryActivity {
  start_time: string;
  title: string;
  description: string;
  location?: string;
  duration_minutes?: number;
}

export interface ItineraryDay {
  day_number: number;
  title: string;
  description?: string;
  activities: ItineraryActivity[];
}

export interface Itinerary {
  id: string;
  trip_id: string;
  title: string;
  description?: string;
  days: ItineraryDay[];
  total_estimated_cost?: number;
  ai_generated: boolean;
  created_at: string;
  updated_at: string;
}

class ItineraryService {
  async getTripItineraries(tripId: string): Promise<Itinerary[]> {
    try {
      const response = await apiClient.get<Itinerary[]>(`/itineraries/trip/${tripId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip itineraries', { component: 'ItineraryService' }, error);
      throw error;
    }
  }

  async getItinerary(itineraryId: string): Promise<Itinerary> {
    try {
      const response = await apiClient.get<Itinerary>(`/itineraries/${itineraryId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get itinerary', { component: 'ItineraryService' }, error);
      throw error;
    }
  }

  async generateItinerary(tripId: string): Promise<{ message: string; task_id: string }> {
    try {
      const response = await apiClient.post<{ message: string; task_id: string }>(`/itineraries/generate/${tripId}`);
      return response.data;
    } catch (error) {
      logger.error('Failed to generate itinerary', { component: 'ItineraryService' }, error);
      throw error;
    }
  }

  async optimizeItinerary(itineraryId: string): Promise<Itinerary> {
    try {
      const response = await apiClient.post<Itinerary>(`/itineraries/${itineraryId}/optimize`);
      return response.data;
    } catch (error) {
      logger.error('Failed to optimize itinerary', { component: 'ItineraryService' }, error);
      throw error;
    }
  }

  async deleteItinerary(itineraryId: string): Promise<void> {
    logger.info('Deleting itinerary', { component: 'ItineraryService', action: 'DELETE_ITINERARY', itineraryId });
    
    try {
      await apiClient.delete(`/itineraries/${itineraryId}`);
      logger.success('Itinerary deleted', { component: 'ItineraryService', itineraryId });
    } catch (error) {
      logger.error('Failed to delete itinerary', { component: 'ItineraryService', itineraryId }, error);
      throw error;
    }
  }
}

export const itineraryService = new ItineraryService();
