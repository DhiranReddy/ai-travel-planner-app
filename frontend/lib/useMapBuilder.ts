/**
 * React hook for map-based itinerary management
 */

import { useState, useCallback } from 'react';
import { apiClient } from './api-client';

export interface Coordinate {
  latitude: number;
  longitude: number;
}

export interface POI {
  id: string;
  name: string;
  coordinate: Coordinate;
  address: string;
  place_id: string;
  category: string;
  duration_minutes: number;
  arrival_time?: string;
}

export interface RouteSegment {
  from_poi_id: string;
  to_poi_id: string;
  distance_km: number;
  duration_minutes: number;
  departure_time: string;
  arrival_time: string;
  mode: string;
}

export interface DailyItinerary {
  day_index: number;
  date: string;
  pois: POI[];
  route_segments: RouteSegment[];
  total_distance_km: number;
  total_travel_time_minutes: number;
}

export interface MapView {
  trip_id: string;
  daily_itineraries: DailyItinerary[];
  total_trip_distance_km: number;
  total_trip_travel_time_minutes: number;
}

export interface OptimizedItinerary {
  day_index: number;
  pois: POI[];
  route_segments: RouteSegment[];
  total_distance_km: number;
  total_travel_time_minutes: number;
  optimization_savings: string;
}

export interface NearbyPOI {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  address: string;
  rating?: number;
  type: string;
}

export interface RouteStatistics {
  day_index: number;
  poi_count: number;
  estimated_walking_time_minutes: number;
  categories: {
    activities: number;
    restaurants: number;
    attractions: number;
  };
}

export const useMapBuilder = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapData, setMapData] = useState<MapView | null>(null);

  const getMapView = useCallback(
    async (tripId: string): Promise<MapView | null> => {
      setLoading(true);
      setError(null);

      try {
        const response = await apiClient.get(`/map-builder/trips/${tripId}/map-view`);
        setMapData(response.data);
        return response.data;
      } catch (err: any) {
        const errorMessage = err.response?.data?.detail || 'Failed to fetch map view';
        setError(errorMessage);
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const optimizeRoute = useCallback(
    async (tripId: string, dayIndex: number): Promise<OptimizedItinerary | null> => {
      setLoading(true);
      setError(null);

      try {
        const response = await apiClient.post(
          `/map-builder/trips/${tripId}/optimize-route`,
          { day_index: dayIndex, travel_mode: 'driving' }
        );
        return response.data;
      } catch (err: any) {
        const errorMessage = err.response?.data?.detail || 'Failed to optimize route';
        setError(errorMessage);
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const geocodeAddress = useCallback(
    async (address: string): Promise<Coordinate | null> => {
      setLoading(true);
      setError(null);

      try {
        const response = await apiClient.post('/map-builder/map/geocode', { address });
        return response.data;
      } catch (err: any) {
        const errorMessage = err.response?.data?.detail || 'Failed to geocode address';
        setError(errorMessage);
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const findNearbyPOIs = useCallback(
    async (
      latitude: number,
      longitude: number,
      radiusMeters: number = 5000,
      poiType: string = 'restaurant'
    ): Promise<NearbyPOI[] | null> => {
      setLoading(true);
      setError(null);

      try {
        const response = await apiClient.post('/map-builder/map/nearby-pois', {
          latitude,
          longitude,
          radius_meters: radiusMeters,
          poi_type: poiType
        });
        return response.data;
      } catch (err: any) {
        const errorMessage = err.response?.data?.detail || 'Failed to search nearby POIs';
        setError(errorMessage);
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const getRouteSummary = useCallback(
    async (tripId: string, dayIndex: number): Promise<RouteStatistics | null> => {
      setLoading(true);
      setError(null);

      try {
        const response = await apiClient.get(
          `/map-builder/trips/${tripId}/route-summary?day_index=${dayIndex}`
        );
        return response.data;
      } catch (err: any) {
        const errorMessage = err.response?.data?.detail || 'Failed to fetch route summary';
        setError(errorMessage);
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  return {
    loading,
    error,
    mapData,
    getMapView,
    optimizeRoute,
    geocodeAddress,
    findNearbyPOIs,
    getRouteSummary
  };
};
