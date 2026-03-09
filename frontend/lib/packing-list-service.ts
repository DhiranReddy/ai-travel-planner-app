import apiClient from './api-client';
import { logger } from './logger';

export interface PackingItem {
  id: string;
  trip_id: string;
  category: string;
  item_name: string;
  quantity: number;
  is_packed: boolean;
  notes?: string;
  added_by: string;
  is_ai_suggested: boolean;
  created_at: string;
  updated_at: string;
}

export interface PackingItemCreate {
  trip_id: string;
  category: string;
  item_name: string;
  quantity?: number;
  notes?: string;
  is_ai_suggested?: boolean;
}

export interface PackingItemUpdate {
  category?: string;
  item_name?: string;
  quantity?: number;
  is_packed?: boolean;
  notes?: string;
}

export interface PackingListSummary {
  total_items: number;
  packed_items: number;
  remaining_items: number;
  completion_percent: number;
  by_category: Record<string, { total: number; packed: number; remaining: number }>;
}

export interface GeneratePackingListRequest {
  trip_id: string;
  include_categories?: string[];
}

class PackingListService {
  async generatePackingList(data: GeneratePackingListRequest): Promise<{ message: string; items: PackingItem[] }> {
    try {
      const response = await apiClient.post<{ message: string; items: PackingItem[] }>('/packing-list/generate', data);
      return response.data;
    } catch (error) {
      logger.error('Failed to generate packing list', { component: 'PackingListService' }, error);
      throw error;
    }
  }

  async createPackingItem(data: PackingItemCreate): Promise<PackingItem> {
    try {
      const response = await apiClient.post<PackingItem>('/packing-list', data);
      return response.data;
    } catch (error) {
      logger.error('Failed to create packing item', { component: 'PackingListService' }, error);
      throw error;
    }
  }

  async getTripPackingList(tripId: string, category?: string, isPacked?: boolean): Promise<PackingItem[]> {
    try {
      const params: any = {};
      if (category) params.category = category;
      if (isPacked !== undefined) params.is_packed = isPacked;
      
      const response = await apiClient.get<PackingItem[]>(`/packing-list/trip/${tripId}`, { params });
      return response.data;
    } catch (error) {
      logger.error('Failed to get trip packing list', { component: 'PackingListService' }, error);
      throw error;
    }
  }

  async getPackingListSummary(tripId: string): Promise<PackingListSummary> {
    try {
      const response = await apiClient.get<PackingListSummary>(`/packing-list/trip/${tripId}/summary`);
      return response.data;
    } catch (error) {
      logger.error('Failed to get packing list summary', { component: 'PackingListService' }, error);
      throw error;
    }
  }

  async updatePackingItem(itemId: string, data: PackingItemUpdate): Promise<PackingItem> {
    try {
      const response = await apiClient.patch<PackingItem>(`/packing-list/${itemId}`, data);
      return response.data;
    } catch (error) {
      logger.error('Failed to update packing item', { component: 'PackingListService' }, error);
      throw error;
    }
  }

  async deletePackingItem(itemId: string): Promise<void> {
    try {
      await apiClient.delete(`/packing-list/${itemId}`);
    } catch (error) {
      logger.error('Failed to delete packing item', { component: 'PackingListService' }, error);
      throw error;
    }
  }
}

export const packingListService = new PackingListService();
