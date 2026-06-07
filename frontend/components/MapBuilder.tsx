'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useMapBuilder, MapView, DailyItinerary, POI, RouteStatistics } from '@/lib/useMapBuilder';

interface MapBuilderProps {
  tripId: string;
  currentDayIndex?: number;
  onPOISelect?: (poi: POI) => void;
}

export const MapBuilder: React.FC<MapBuilderProps> = ({
  tripId,
  currentDayIndex = 0,
  onPOISelect
}) => {
  const {
    loading,
    error,
    mapData,
    getMapView,
    optimizeRoute,
    getRouteSummary
  } = useMapBuilder();

  const [selectedDay, setSelectedDay] = useState(currentDayIndex);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [routeStats, setRouteStats] = useState<RouteStatistics | null>(null);
  const [draggedPOI, setDraggedPOI] = useState<POI | null>(null);
  const [showOptimizationResult, setShowOptimizationResult] = useState(false);

  // Load map view on component mount
  useEffect(() => {
    getMapView(tripId);
  }, [tripId, getMapView]);

  // Load route statistics when day changes
  useEffect(() => {
    if (mapData) {
      getRouteSummary(tripId, selectedDay).then(stats => {
        if (stats) setRouteStats(stats);
      });
    }
  }, [selectedDay, mapData, tripId, getRouteSummary]);

  const handleOptimizeRoute = useCallback(async () => {
    setIsOptimizing(true);
    const result = await optimizeRoute(tripId, selectedDay);
    if (result) {
      setShowOptimizationResult(true);
      // Auto-hide result after 5 seconds
      setTimeout(() => setShowOptimizationResult(false), 5000);
    }
    setIsOptimizing(false);
  }, [tripId, selectedDay, optimizeRoute]);

  const handleDragStart = (poi: POI) => {
    setDraggedPOI(poi);
  };

  const handleDragEnd = () => {
    setDraggedPOI(null);
  };

  if (loading && !mapData) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading map...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-700 font-semibold">Error loading map</p>
        <p className="text-red-600 text-sm">{error}</p>
      </div>
    );
  }

  if (!mapData || mapData.daily_itineraries.length === 0) {
    return (
      <div className="bg-gray-50 border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
        <p className="text-gray-600">No itinerary data available</p>
      </div>
    );
  }

  const currentDayItinerary = mapData.daily_itineraries[selectedDay];

  return (
    <div className="space-y-6 bg-white rounded-lg shadow-md">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-t-lg">
        <h2 className="text-2xl font-bold mb-2">Map-Based Itinerary</h2>
        <p className="text-blue-100">View and optimize your route for efficient travel</p>
      </div>

      <div className="p-6 space-y-6">
        {/* Day Selection */}
        <div className="flex gap-2 overflow-x-auto pb-2">
          {mapData.daily_itineraries.map((_, dayIdx) => (
            <button
              key={dayIdx}
              onClick={() => setSelectedDay(dayIdx)}
              className={`px-4 py-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                selectedDay === dayIdx
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
              }`}
            >
              Day {dayIdx + 1}
            </button>
          ))}
        </div>

        {/* Trip Statistics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            label="Total Distance"
            value={`${currentDayItinerary.total_distance_km} km`}
            icon="📍"
          />
          <StatCard
            label="Travel Time"
            value={`${currentDayItinerary.total_travel_time_minutes} min`}
            icon="⏱️"
          />
          <StatCard
            label="POIs"
            value={currentDayItinerary.pois.length.toString()}
            icon="📌"
          />
          {routeStats && (
            <StatCard
              label="Walk Time"
              value={`${routeStats.estimated_walking_time_minutes} min`}
              icon="🚶"
            />
          )}
        </div>

        {/* Optimize Route Button */}
        <div className="flex gap-2">
          <button
            onClick={handleOptimizeRoute}
            disabled={isOptimizing || currentDayItinerary.pois.length < 2}
            className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
          >
            {isOptimizing ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                Optimizing...
              </>
            ) : (
              <>
                <span>🔄</span>
                Optimize Route
              </>
            )}
          </button>
        </div>

        {/* Optimization Result Alert */}
        {showOptimizationResult && (
          <div className="bg-green-50 border border-green-200 border-l-4 border-l-green-500 p-4 rounded">
            <p className="text-green-700 font-semibold">Route optimized!</p>
            <p className="text-green-600 text-sm">Reorder has been calculated for minimal travel distance.</p>
          </div>
        )}

        {/* Map Container (Mock) */}
        <div className="bg-gradient-to-br from-blue-100 to-blue-50 border-2 border-blue-200 rounded-lg p-6 min-h-[400px] flex items-center justify-center">
          <div className="text-center">
            <p className="text-blue-700 font-semibold mb-4">📍 Interactive Map View</p>
            <p className="text-blue-600 text-sm mb-4">
              {currentDayItinerary.pois.length} POIs plotted for Day {selectedDay + 1}
            </p>
            <p className="text-blue-500 text-xs">
              Note: Integrate with react-map-gl or Leaflet for live mapping
            </p>
          </div>
        </div>

        {/* POIs List */}
        <div className="space-y-3">
          <h3 className="text-lg font-semibold text-gray-800">Points of Interest</h3>
          {currentDayItinerary.pois.length === 0 ? (
            <p className="text-gray-500 text-center py-8">No POIs for this day</p>
          ) : (
            <div className="grid gap-3">
              {currentDayItinerary.pois.map((poi, idx) => (
                <POICard
                  key={poi.id}
                  poi={poi}
                  index={idx}
                  isSelected={draggedPOI?.id === poi.id}
                  onDragStart={() => handleDragStart(poi)}
                  onDragEnd={handleDragEnd}
                  onSelect={() => onPOISelect?.(poi)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Route Segments Info */}
        {currentDayItinerary.route_segments.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-gray-800">Route Details</h3>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {currentDayItinerary.route_segments.map((segment, idx) => (
                <RouteSegmentCard key={idx} segment={segment} />
              ))}
            </div>
          </div>
        )}

        {/* Category Breakdown */}
        {routeStats && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="font-semibold text-gray-800 mb-3">Category Breakdown</h3>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <p className="text-2xl font-bold text-blue-600">
                  {routeStats.categories.activities}
                </p>
                <p className="text-sm text-gray-600">Activities</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-orange-600">
                  {routeStats.categories.restaurants}
                </p>
                <p className="text-sm text-gray-600">Restaurants</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-green-600">
                  {routeStats.categories.attractions}
                </p>
                <p className="text-sm text-gray-600">Attractions</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Trip Summary Footer */}
      <div className="bg-gray-50 border-t p-4 rounded-b-lg">
        <div className="grid grid-cols-3 gap-4 text-center text-sm">
          <div>
            <p className="text-gray-600">Total Trip Distance</p>
            <p className="text-lg font-bold text-gray-900">{mapData.total_trip_distance_km} km</p>
          </div>
          <div>
            <p className="text-gray-600">Total Travel Time</p>
            <p className="text-lg font-bold text-gray-900">{mapData.total_trip_travel_time_minutes} min</p>
          </div>
          <div>
            <p className="text-gray-600">Total Days</p>
            <p className="text-lg font-bold text-gray-900">{mapData.daily_itineraries.length} days</p>
          </div>
        </div>
      </div>
    </div>
  );
};

// Helper Components
interface StatCardProps {
  label: string;
  value: string;
  icon: string;
}

const StatCard: React.FC<StatCardProps> = ({ label, value, icon }) => (
  <div className="bg-gradient-to-br from-gray-50 to-gray-100 border border-gray-200 rounded-lg p-4 text-center">
    <p className="text-2xl mb-2">{icon}</p>
    <p className="text-sm text-gray-600 mb-1">{label}</p>
    <p className="text-lg font-bold text-gray-900">{value}</p>
  </div>
);

interface POICardProps {
  poi: POI;
  index: number;
  isSelected: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onSelect: () => void;
}

const POICard: React.FC<POICardProps> = ({
  poi,
  index,
  isSelected,
  onDragStart,
  onDragEnd,
  onSelect
}) => {
  const categoryColors: Record<string, string> = {
    restaurant: 'bg-orange-100 text-orange-700',
    attraction: 'bg-green-100 text-green-700',
    activity: 'bg-blue-100 text-blue-700',
    hotel: 'bg-purple-100 text-purple-700'
  };

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onSelect}
      className={`p-4 border rounded-lg cursor-move transition-all ${
        isSelected
          ? 'border-blue-500 bg-blue-50 shadow-lg'
          : 'border-gray-200 bg-white hover:shadow-md'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 text-xl">
          {poi.category === 'restaurant' && '🍽️'}
          {poi.category === 'attraction' && '🎭'}
          {poi.category === 'activity' && '🎪'}
          {poi.category === 'hotel' && '🏨'}
          {!['restaurant', 'attraction', 'activity', 'hotel'].includes(poi.category) && '📍'}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-semibold text-gray-900">{index + 1}. {poi.name}</span>
            <span
              className={`text-xs px-2 py-1 rounded-full ${
                categoryColors[poi.category] || 'bg-gray-100 text-gray-700'
              }`}
            >
              {poi.category}
            </span>
          </div>
          <p className="text-sm text-gray-600 truncate">{poi.address}</p>
          <p className="text-xs text-gray-500 mt-1">⏱️ {poi.duration_minutes} min</p>
          {poi.arrival_time && (
            <p className="text-xs text-blue-600 mt-1">🕐 {new Date(poi.arrival_time).toLocaleTimeString()}</p>
          )}
        </div>
      </div>
    </div>
  );
};

interface RouteSegmentCardProps {
  segment: any;
}

const RouteSegmentCard: React.FC<RouteSegmentCardProps> = ({ segment }) => (
  <div className="bg-white border border-gray-200 rounded p-3 text-sm">
    <div className="flex items-center justify-between">
      <div className="flex-1">
        <p className="font-semibold text-gray-900 mb-1">
          {segment.from_poi_id} → {segment.to_poi_id}
        </p>
        <div className="grid grid-cols-2 gap-2 text-gray-600">
          <span>📍 {segment.distance_km} km</span>
          <span>⏱️ {segment.duration_minutes} min</span>
        </div>
      </div>
      <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">
        {segment.mode}
      </span>
    </div>
  </div>
);

export default MapBuilder;
