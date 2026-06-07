"""
Pydantic schemas for map-based itinerary builder
"""

from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime
from enum import Enum


class TravelMode(str, Enum):
    """Travel mode options"""
    DRIVING = "driving"
    WALKING = "walking"
    TRANSIT = "transit"
    BICYCLING = "bicycling"


class POICategory(str, Enum):
    """Point of Interest categories"""
    RESTAURANT = "restaurant"
    ATTRACTION = "attraction"
    HOTEL = "hotel"
    ACTIVITY = "activity"
    SHOPPING = "shopping"
    OTHER = "other"


class CoordinateSchema(BaseModel):
    """Geographic coordinate"""
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)


class POISchema(BaseModel):
    """Point of Interest representation"""
    id: str
    name: str
    coordinate: CoordinateSchema
    address: str
    place_id: str
    category: POICategory
    duration_minutes: int = Field(60, ge=15, le=480)
    arrival_time: Optional[datetime] = None


class CreatePOISchema(BaseModel):
    """Schema for creating a new POI in itinerary"""
    name: str
    address: str
    place_id: str
    category: POICategory
    duration_minutes: int = Field(60, ge=15, le=480)
    day_index: int = Field(..., ge=0)
    sequence_order: int = Field(..., ge=0)


class RouteSegmentSchema(BaseModel):
    """A segment of route between two POIs"""
    from_poi_id: str
    to_poi_id: str
    distance_km: float = Field(..., ge=0)
    duration_minutes: int = Field(..., ge=0)
    departure_time: datetime
    arrival_time: datetime
    mode: TravelMode = TravelMode.DRIVING


class DailyItinerarySchema(BaseModel):
    """Daily itinerary with POIs and route segments"""
    day_index: int
    date: datetime
    pois: List[POISchema]
    route_segments: List[RouteSegmentSchema]
    total_distance_km: float
    total_travel_time_minutes: int


class OptimizeRouteSchema(BaseModel):
    """Schema for requesting route optimization"""
    day_index: int = Field(..., ge=0)
    travel_mode: TravelMode = TravelMode.DRIVING


class OptimizedItinerarySchema(BaseModel):
    """Optimized itinerary with route details"""
    day_index: int
    pois: List[POISchema]
    route_segments: List[RouteSegmentSchema]
    total_distance_km: float
    total_travel_time_minutes: int
    optimization_savings: str  # e.g., "Saved 15 minutes"


class NearbyPOIsSchema(BaseModel):
    """Nearby POIs search result"""
    id: str
    name: str
    latitude: float
    longitude: float
    address: str
    rating: Optional[float] = None
    type: str


class NearbyPOIsRequestSchema(BaseModel):
    """Request for finding nearby POIs"""
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    radius_meters: int = Field(5000, ge=100, le=50000)
    poi_type: POICategory


class GeocodingSchema(BaseModel):
    """Schema for geocoding an address"""
    address: str = Field(..., min_length=1)


class MapViewSchema(BaseModel):
    """Full map view for a trip"""
    trip_id: str
    daily_itineraries: List[DailyItinerarySchema]
    total_trip_distance_km: float
    total_trip_travel_time_minutes: int


class UpdatePOIOrderSchema(BaseModel):
    """Schema for updating POI order"""
    day_index: int
    poi_id: str
    new_sequence_order: int


class DeletePOISchema(BaseModel):
    """Schema for deleting a POI"""
    day_index: int
    poi_id: str


class MapStatisticsSchema(BaseModel):
    """Daily statistics for the itinerary"""
    day_index: int
    date: datetime
    total_distance_km: float
    total_travel_time_minutes: int
    number_of_pois: int
    average_time_per_poi_minutes: float
    most_common_category: str
