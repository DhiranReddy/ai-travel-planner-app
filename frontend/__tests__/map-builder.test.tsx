/**
 * Tests for map builder hook and component
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import { render, screen, fireEvent } from '@testing-library/react';
import { useMapBuilder } from '@/lib/useMapBuilder';
import { MapBuilder } from '@/components/MapBuilder';
import * as apiClient from '@/lib/api-client';

// Mock the api-client
jest.mock('@/lib/api-client');

describe('useMapBuilder Hook', () => {
  const mockMapData = {
    trip_id: 'trip_123',
    daily_itineraries: [
      {
        day_index: 0,
        date: '2024-01-01T00:00:00Z',
        pois: [
          {
            id: 'poi_1',
            name: 'Central Park',
            coordinate: { latitude: 40.7128, longitude: -74.0060 },
            address: 'NYC',
            place_id: 'place_1',
            category: 'attraction',
            duration_minutes: 60
          }
        ],
        route_segments: [],
        total_distance_km: 0,
        total_travel_time_minutes: 0
      }
    ],
    total_trip_distance_km: 10.5,
    total_trip_travel_time_minutes: 120
  };

  const mockOptimizedItinerary = {
    day_index: 0,
    pois: [
      {
        id: 'poi_1',
        name: 'Central Park',
        coordinate: { latitude: 40.7128, longitude: -74.0060 },
        address: 'NYC',
        place_id: 'place_1',
        category: 'attraction',
        duration_minutes: 60
      },
      {
        id: 'poi_2',
        name: 'Times Square',
        coordinate: { latitude: 40.7580, longitude: -73.9855 },
        address: 'NYC',
        place_id: 'place_2',
        category: 'attraction',
        duration_minutes: 45
      }
    ],
    route_segments: [
      {
        from_poi_id: 'poi_1',
        to_poi_id: 'poi_2',
        distance_km: 3.2,
        duration_minutes: 15,
        departure_time: '2024-01-01T10:00:00Z',
        arrival_time: '2024-01-01T10:15:00Z',
        mode: 'driving'
      }
    ],
    total_distance_km: 3.2,
    total_travel_time_minutes: 15,
    optimization_savings: 'Saved 1.5 km of travel'
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getMapView', () => {
    it('should fetch and set map data successfully', async () => {
      (apiClient.apiClient.get as jest.Mock).mockResolvedValueOnce({
        data: mockMapData
      });

      const { result } = renderHook(() => useMapBuilder());

      act(() => {
        result.current.getMapView('trip_123');
      });

      expect(result.current.loading).toBe(true);

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.mapData).toEqual(mockMapData);
      expect(result.current.error).toBeNull();
    });

    it('should handle API errors', async () => {
      const errorMessage = 'Failed to fetch map view';
      (apiClient.apiClient.get as jest.Mock).mockRejectedValueOnce({
        response: { data: { detail: errorMessage } }
      });

      const { result } = renderHook(() => useMapBuilder());

      act(() => {
        result.current.getMapView('trip_123');
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.error).toBe(errorMessage);
      expect(result.current.mapData).toBeNull();
    });

    it('should set default error message on network error', async () => {
      (apiClient.apiClient.get as jest.Mock).mockRejectedValueOnce(
        new Error('Network error')
      );

      const { result } = renderHook(() => useMapBuilder());

      act(() => {
        result.current.getMapView('trip_123');
      });

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.error).toBe('Failed to fetch map view');
    });
  });

  describe('optimizeRoute', () => {
    it('should optimize route successfully', async () => {
      (apiClient.apiClient.post as jest.Mock).mockResolvedValueOnce({
        data: mockOptimizedItinerary
      });

      const { result } = renderHook(() => useMapBuilder());

      let optimizedResult;
      await act(async () => {
        optimizedResult = await result.current.optimizeRoute('trip_123', 0);
      });

      expect(optimizedResult).toEqual(mockOptimizedItinerary);
      expect(optimizedResult.optimization_savings).toBe('Saved 1.5 km of travel');
    });

    it('should handle optimization errors', async () => {
      const errorMessage = 'Failed to optimize route';
      (apiClient.apiClient.post as jest.Mock).mockRejectedValueOnce({
        response: { data: { detail: errorMessage } }
      });

      const { result } = renderHook(() => useMapBuilder());

      let optimizedResult;
      await act(async () => {
        optimizedResult = await result.current.optimizeRoute('trip_123', 0);
      });

      expect(optimizedResult).toBeNull();
      expect(result.current.error).toBe(errorMessage);
    });

    it('should call API with correct parameters', async () => {
      (apiClient.apiClient.post as jest.Mock).mockResolvedValueOnce({
        data: mockOptimizedItinerary
      });

      const { result } = renderHook(() => useMapBuilder());

      await act(async () => {
        await result.current.optimizeRoute('trip_123', 1);
      });

      expect(apiClient.apiClient.post).toHaveBeenCalledWith(
        '/map-builder/trips/trip_123/optimize-route',
        { day_index: 1, travel_mode: 'driving' }
      );
    });
  });

  describe('geocodeAddress', () => {
    it('should geocode address successfully', async () => {
      const mockCoordinate = { latitude: 40.7128, longitude: -74.0060 };
      (apiClient.apiClient.post as jest.Mock).mockResolvedValueOnce({
        data: mockCoordinate
      });

      const { result } = renderHook(() => useMapBuilder());

      let geoResult;
      await act(async () => {
        geoResult = await result.current.geocodeAddress('Central Park, NYC');
      });

      expect(geoResult).toEqual(mockCoordinate);
      expect(apiClient.apiClient.post).toHaveBeenCalledWith(
        '/map-builder/map/geocode',
        { address: 'Central Park, NYC' }
      );
    });

    it('should handle geocoding errors', async () => {
      const errorMessage = 'Could not geocode address';
      (apiClient.apiClient.post as jest.Mock).mockRejectedValueOnce({
        response: { data: { detail: errorMessage } }
      });

      const { result } = renderHook(() => useMapBuilder());

      let geoResult;
      await act(async () => {
        geoResult = await result.current.geocodeAddress('Invalid Address');
      });

      expect(geoResult).toBeNull();
      expect(result.current.error).toBe(errorMessage);
    });
  });

  describe('findNearbyPOIs', () => {
    it('should find nearby POIs successfully', async () => {
      const mockPOIs = [
        {
          id: 'rest_1',
          name: 'Local Bistro',
          latitude: 40.7128,
          longitude: -74.0060,
          address: '123 Main St',
          rating: 4.5,
          type: 'restaurant'
        }
      ];

      (apiClient.apiClient.post as jest.Mock).mockResolvedValueOnce({
        data: mockPOIs
      });

      const { result } = renderHook(() => useMapBuilder());

      let poisResult;
      await act(async () => {
        poisResult = await result.current.findNearbyPOIs(40.7128, -74.0060);
      });

      expect(poisResult).toEqual(mockPOIs);
    });

    it('should handle nearby POIs errors', async () => {
      const errorMessage = 'Failed to search nearby POIs';
      (apiClient.apiClient.post as jest.Mock).mockRejectedValueOnce({
        response: { data: { detail: errorMessage } }
      });

      const { result } = renderHook(() => useMapBuilder());

      let poisResult;
      await act(async () => {
        poisResult = await result.current.findNearbyPOIs(40.7128, -74.0060);
      });

      expect(poisResult).toBeNull();
      expect(result.current.error).toBe(errorMessage);
    });

    it('should use custom radius and POI type', async () => {
      (apiClient.apiClient.post as jest.Mock).mockResolvedValueOnce({
        data: []
      });

      const { result } = renderHook(() => useMapBuilder());

      await act(async () => {
        await result.current.findNearbyPOIs(40.7128, -74.0060, 3000, 'attraction');
      });

      expect(apiClient.apiClient.post).toHaveBeenCalledWith(
        '/map-builder/map/nearby-pois',
        {
          latitude: 40.7128,
          longitude: -74.0060,
          radius_meters: 3000,
          poi_type: 'attraction'
        }
      );
    });
  });

  describe('getRouteSummary', () => {
    it('should fetch route summary successfully', async () => {
      const mockStats = {
        day_index: 0,
        poi_count: 3,
        estimated_walking_time_minutes: 90,
        categories: { activities: 1, restaurants: 1, attractions: 1 }
      };

      (apiClient.apiClient.get as jest.Mock).mockResolvedValueOnce({
        data: mockStats
      });

      const { result } = renderHook(() => useMapBuilder());

      let statsResult;
      await act(async () => {
        statsResult = await result.current.getRouteSummary('trip_123', 0);
      });

      expect(statsResult).toEqual(mockStats);
    });

    it('should handle route summary errors', async () => {
      const errorMessage = 'Failed to fetch route summary';
      (apiClient.apiClient.get as jest.Mock).mockRejectedValueOnce({
        response: { data: { detail: errorMessage } }
      });

      const { result } = renderHook(() => useMapBuilder());

      let statsResult;
      await act(async () => {
        statsResult = await result.current.getRouteSummary('trip_123', 0);
      });

      expect(statsResult).toBeNull();
      expect(result.current.error).toBe(errorMessage);
    });
  });
});

describe('MapBuilder Component', () => {
  const mockMapData = {
    trip_id: 'trip_123',
    daily_itineraries: [
      {
        day_index: 0,
        date: '2024-01-01T00:00:00Z',
        pois: [
          {
            id: 'poi_1',
            name: 'Central Park',
            coordinate: { latitude: 40.7128, longitude: -74.0060 },
            address: 'New York, USA',
            place_id: 'place_1',
            category: 'attraction',
            duration_minutes: 60
          },
          {
            id: 'poi_2',
            name: 'Times Square',
            coordinate: { latitude: 40.7580, longitude: -73.9855 },
            address: 'New York, USA',
            place_id: 'place_2',
            category: 'attraction',
            duration_minutes: 45
          }
        ],
        route_segments: [],
        total_distance_km: 3.5,
        total_travel_time_minutes: 30
      },
      {
        day_index: 1,
        date: '2024-01-02T00:00:00Z',
        pois: [],
        route_segments: [],
        total_distance_km: 0,
        total_travel_time_minutes: 0
      }
    ],
    total_trip_distance_km: 25.5,
    total_trip_travel_time_minutes: 180
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (apiClient.apiClient.get as jest.Mock).mockResolvedValue({
      data: mockMapData
    });
  });

  it('should render loading state initially', () => {
    (apiClient.apiClient.get as jest.Mock).mockImplementation(
      () => new Promise(() => {}) // Never resolves
    );

    render(<MapBuilder tripId="trip_123" />);
    expect(screen.getByText(/loading map/i)).toBeInTheDocument();
  });

  it('should render map view after loading', async () => {
    render(<MapBuilder tripId="trip_123" />);

    await waitFor(() => {
      expect(screen.getByText(/interactive map view/i)).toBeInTheDocument();
    });
  });

  it('should display day navigation buttons', async () => {
    render(<MapBuilder tripId="trip_123" />);

    await waitFor(() => {
      expect(screen.getByText('Day 1')).toBeInTheDocument();
      expect(screen.getByText('Day 2')).toBeInTheDocument();
    });
  });

  it('should display POI information', async () => {
    render(<MapBuilder tripId="trip_123" />);

    await waitFor(() => {
      expect(screen.getByText('Central Park')).toBeInTheDocument();
      expect(screen.getByText('Times Square')).toBeInTheDocument();
    });
  });

  it('should display trip statistics', async () => {
    render(<MapBuilder tripId="trip_123" />);

    await waitFor(() => {
      expect(screen.getByText('25.5 km')).toBeInTheDocument();
      expect(screen.getByText('180 min')).toBeInTheDocument();
    });
  });

  it('should switch days when clicking day button', async () => {
    render(<MapBuilder tripId="trip_123" />);

    await waitFor(() => {
      const day2Button = screen.getByText('Day 2');
      fireEvent.click(day2Button);
    });

    // Day 2 should be selected
    expect(screen.getByText('Day 2')).toHaveClass('bg-blue-500');
  });

  it('should disable optimize button when fewer than 2 POIs', async () => {
    render(<MapBuilder tripId="trip_123" currentDayIndex={1} />);

    await waitFor(() => {
      const optimizeButton = screen.getByText('Optimize Route') as HTMLButtonElement;
      expect(optimizeButton.disabled).toBe(true);
    });
  });

  it('should call optimize route when button clicked', async () => {
    (apiClient.apiClient.post as jest.Mock).mockResolvedValueOnce({
      data: {
        day_index: 0,
        pois: [],
        route_segments: [],
        total_distance_km: 2.5,
        total_travel_time_minutes: 20,
        optimization_savings: 'Saved 1 km of travel'
      }
    });

    render(<MapBuilder tripId="trip_123" />);

    await waitFor(() => {
      const optimizeButton = screen.getByText('Optimize Route');
      fireEvent.click(optimizeButton);
    });

    expect(apiClient.apiClient.post).toHaveBeenCalledWith(
      '/map-builder/trips/trip_123/optimize-route',
      { day_index: 0, travel_mode: 'driving' }
    );
  });

  it('should call onPOISelect when POI is clicked', async () => {
    const mockCallback = jest.fn();
    render(<MapBuilder tripId="trip_123" onPOISelect={mockCallback} />);

    await waitFor(() => {
      const centralPark = screen.getByText('Central Park').closest('[draggable]');
      fireEvent.click(centralPark!);
    });

    expect(mockCallback).toHaveBeenCalled();
  });

  it('should display error message when API fails', async () => {
    (apiClient.apiClient.get as jest.Mock).mockRejectedValueOnce({
      response: { data: { detail: 'Trip not found' } }
    });

    render(<MapBuilder tripId="invalid_trip" />);

    await waitFor(() => {
      expect(screen.getByText('Error loading map')).toBeInTheDocument();
      expect(screen.getByText('Trip not found')).toBeInTheDocument();
    });
  });

  it('should display category breakdown', async () => {
    render(<MapBuilder tripId="trip_123" />);

    await waitFor(() => {
      expect(screen.getByText('Category Breakdown')).toBeInTheDocument();
      expect(screen.getByText('Activities')).toBeInTheDocument();
      expect(screen.getByText('Restaurants')).toBeInTheDocument();
      expect(screen.getByText('Attractions')).toBeInTheDocument();
    });
  });

  it('should show empty state when no POIs', async () => {
    const emptyMapData = {
      ...mockMapData,
      daily_itineraries: [
        {
          ...mockMapData.daily_itineraries[0],
          pois: []
        }
      ]
    };
    (apiClient.apiClient.get as jest.Mock).mockResolvedValueOnce({
      data: emptyMapData
    });

    render(<MapBuilder tripId="trip_123" />);

    await waitFor(() => {
      expect(screen.getByText(/no pois for this day/i)).toBeInTheDocument();
    });
  });
});
