import apiClient, { AI_REQUEST_TIMEOUT_MS } from './api-client';
import { logger } from './logger';

export interface ItineraryActivity {
  time: string;
  activity: string;
  location?: string;
  notes?: string;
  cost?: string;
}

export interface ItineraryRestaurant {
  meal: string;           // "Breakfast" | "Lunch" | "Dinner"
  name: string;
  cuisine?: string;
  specialty?: string;
  address?: string;
  cost?: string;
  tip?: string;
}

export interface ItineraryAttraction {
  name: string;
  address?: string;
  cost?: string;
  duration?: string;
  best_time?: string;
  tip?: string;
}

export interface ItineraryDay {
  day: number;
  date: string;
  theme?: string;
  activities: ItineraryActivity[];
  restaurants?: ItineraryRestaurant[];
  attractions?: ItineraryAttraction[];
  estimatedBudget?: number;
}

export interface Itinerary {
  id: string;
  trip_id: string;
  version: number;
  daily_schedule: ItineraryDay[];
  accommodations?: Record<string, any>[];
  transportation?: Record<string, any>[];
  estimated_cost?: Record<string, any>;
  travelTips?: string[];
  created_at: string;
  updated_at: string;
}

export interface UpdateItineraryScheduleResponse {
  message: string;
  overlap_warnings: string[];
  itinerary: Itinerary;
}

export interface PackingItem {
  item: string;
  essential: boolean;
  quantity: string;
  note?: string;
}

export interface PackingCategory {
  name: string;
  items: PackingItem[];
}

export interface PackingList {
  categories: PackingCategory[];
  tips: string[];
}

/** While a plan is written: the day themes so far ('round' 2 is a rewrite that fixes problems). */
export interface PlanProgress {
  total_days: number;
  days: string[];
  round: number;
}

export interface GenerationStatus {
  generating: boolean;
  progress?: PlanProgress | null;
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

  async generateItinerary(tripId: string): Promise<{ message: string; itinerary_id: string; version: number }> {
    try {
      const response = await apiClient.post<{ message: string; itinerary_id: string; version: number }>(
        `/itineraries/generate/${tripId}`,
        {},
        { timeout: AI_REQUEST_TIMEOUT_MS },
      );
      return response.data;
    } catch (error) {
      logger.error('Failed to generate itinerary', { component: 'ItineraryService' }, error);
      throw error;
    }
  }

  /** Whether a plan is being generated for the trip right now (e.g. started before a page reload). */
  async getGenerationStatus(tripId: string): Promise<GenerationStatus> {
    const response = await apiClient.get<GenerationStatus>(`/itineraries/generation-status/${tripId}`);
    return response.data;
  }

  async optimizeItinerary(
    itineraryId: string,
    feedback: string,
    optimizationType: string = 'general'
  ): Promise<Itinerary> {
    try {
      const response = await apiClient.post<Itinerary>(`/itineraries/${itineraryId}/optimize`, {
        feedback,
        optimization_type: optimizationType,
      }, { timeout: AI_REQUEST_TIMEOUT_MS });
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

  async updateItinerarySchedule(
    itineraryId: string,
    dailySchedule: ItineraryDay[]
  ): Promise<UpdateItineraryScheduleResponse> {
    try {
      const response = await apiClient.patch<UpdateItineraryScheduleResponse>(
        `/itineraries/${itineraryId}/schedule`,
        { daily_schedule: dailySchedule }
      );
      return response.data;
    } catch (error) {
      logger.error('Failed to update itinerary schedule', { component: 'ItineraryService' }, error);
      throw error;
    }
  }

  async generatePackingList(tripId: string, itineraryId?: string): Promise<PackingList> {
    try {
      const response = await apiClient.post<PackingList>(
        `/itineraries/packing-list/${tripId}`,
        itineraryId ? { itinerary_id: itineraryId } : {},
        { timeout: AI_REQUEST_TIMEOUT_MS },
      );
      return response.data;
    } catch (error) {
      logger.error('Failed to generate packing list', { component: 'ItineraryService' }, error);
      throw error;
    }
  }
}

export const itineraryService = new ItineraryService();
