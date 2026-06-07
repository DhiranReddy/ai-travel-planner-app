"""
Map-based itinerary builder service for drag-and-drop POI placement and route optimization
"""

from typing import List, Dict, Optional, Tuple
from datetime import datetime, timedelta
from dataclasses import dataclass, asdict
import math
import httpx
from fastapi import HTTPException
from backend.utils.config import config
import logging

logger = logging.getLogger(__name__)


@dataclass
class Coordinate:
    """Geographic coordinate representation"""
    latitude: float
    longitude: float
    
    def to_dict(self) -> Dict:
        return {"latitude": self.latitude, "longitude": self.longitude}


@dataclass
class POI:
    """Point of Interest on the map"""
    id: str
    name: str
    coordinate: Coordinate
    address: str
    place_id: str
    category: str  # restaurant, attraction, hotel, activity
    duration_minutes: int = 60
    arrival_time: Optional[datetime] = None
    
    def to_dict(self) -> Dict:
        return {
            "id": self.id,
            "name": self.name,
            "coordinate": self.coordinate.to_dict(),
            "address": self.address,
            "place_id": self.place_id,
            "category": self.category,
            "duration_minutes": self.duration_minutes,
            "arrival_time": self.arrival_time.isoformat() if self.arrival_time else None
        }


@dataclass
class RouteSegment:
    """A segment of a route between two POIs"""
    from_poi_id: str
    to_poi_id: str
    distance_km: float
    duration_minutes: int
    departure_time: datetime
    arrival_time: datetime
    mode: str = "driving"  # driving, walking, transit, bicycling
    
    def to_dict(self) -> Dict:
        return {
            "from_poi_id": self.from_poi_id,
            "to_poi_id": self.to_poi_id,
            "distance_km": round(self.distance_km, 2),
            "duration_minutes": self.duration_minutes,
            "departure_time": self.departure_time.isoformat(),
            "arrival_time": self.arrival_time.isoformat(),
            "mode": self.mode
        }


class MapBuilderService:
    """Service for map-based itinerary building with route optimization"""
    
    def __init__(self):
        self.google_maps_key = config.GOOGLE_MAPS_API_KEY
        self.base_url = "https://maps.googleapis.com/maps/api"
        
    async def geocode_address(self, address: str) -> Coordinate:
        """Convert address to coordinates using Google Geocoding API"""
        if not self.google_maps_key:
            logger.warning("Google Maps API key not configured, using mock geocoding")
            return self._mock_geocode(address)
        
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    f"{self.base_url}/geocode/json",
                    params={
                        "address": address,
                        "key": self.google_maps_key
                    }
                )
                response.raise_for_status()
                data = response.json()
                
                if data.get("status") != "OK" or not data.get("results"):
                    raise HTTPException(
                        status_code=400,
                        detail=f"Could not geocode address: {address}"
                    )
                
                location = data["results"][0]["geometry"]["location"]
                return Coordinate(
                    latitude=location["lat"],
                    longitude=location["lng"]
                )
        except httpx.HTTPError as e:
            logger.error(f"Geocoding error: {e}")
            raise HTTPException(status_code=500, detail="Geocoding service error")
    
    async def calculate_route(
        self,
        from_coord: Coordinate,
        to_coord: Coordinate,
        mode: str = "driving"
    ) -> Dict:
        """Calculate route between two coordinates using Google Directions API"""
        if not self.google_maps_key:
            logger.warning("Google Maps API key not configured, using mock route calculation")
            return self._mock_route_calculation(from_coord, to_coord, mode)
        
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    f"{self.base_url}/directions/json",
                    params={
                        "origin": f"{from_coord.latitude},{from_coord.longitude}",
                        "destination": f"{to_coord.latitude},{to_coord.longitude}",
                        "mode": mode,
                        "key": self.google_maps_key
                    }
                )
                response.raise_for_status()
                data = response.json()
                
                if data.get("status") != "OK" or not data.get("routes"):
                    raise HTTPException(
                        status_code=400,
                        detail="Could not calculate route"
                    )
                
                route = data["routes"][0]
                leg = route["legs"][0]
                
                return {
                    "distance_km": leg["distance"]["value"] / 1000,
                    "duration_minutes": leg["duration"]["value"] // 60,
                    "steps": len(route["legs"][0].get("steps", []))
                }
        except httpx.HTTPError as e:
            logger.error(f"Directions error: {e}")
            raise HTTPException(status_code=500, detail="Directions service error")
    
    async def optimize_route(
        self,
        pois: List[POI],
        start_time: datetime
    ) -> Tuple[List[POI], List[RouteSegment]]:
        """
        Optimize the order of POIs for minimal travel distance.
        Uses nearest neighbor algorithm for reasonable performance.
        """
        if len(pois) <= 1:
            return pois, []
        
        # Simplified nearest neighbor algorithm
        optimized_pois = [pois[0]]
        remaining = pois[1:]
        route_segments = []
        current_time = start_time
        
        while remaining:
            last_poi = optimized_pois[-1]
            
            # Find nearest POI
            nearest_poi = min(
                remaining,
                key=lambda p: self._haversine_distance(
                    last_poi.coordinate.latitude,
                    last_poi.coordinate.longitude,
                    p.coordinate.latitude,
                    p.coordinate.longitude
                )
            )
            
            # Calculate travel time
            route_info = await self.calculate_route(
                last_poi.coordinate,
                nearest_poi.coordinate,
                mode="driving"
            )
            
            # Create route segment
            departure_time = current_time + timedelta(minutes=last_poi.duration_minutes)
            arrival_time = departure_time + timedelta(minutes=route_info["duration_minutes"])
            current_time = arrival_time
            
            segment = RouteSegment(
                from_poi_id=last_poi.id,
                to_poi_id=nearest_poi.id,
                distance_km=route_info["distance_km"],
                duration_minutes=route_info["duration_minutes"],
                departure_time=departure_time,
                arrival_time=arrival_time,
                mode="driving"
            )
            
            route_segments.append(segment)
            nearest_poi.arrival_time = arrival_time
            optimized_pois.append(nearest_poi)
            remaining.remove(nearest_poi)
        
        return optimized_pois, route_segments
    
    def validate_poi_coordinates(self, poi: POI) -> bool:
        """Validate POI coordinates are within reasonable bounds"""
        lat = poi.coordinate.latitude
        lon = poi.coordinate.longitude
        
        # Basic validation: latitude [-90, 90], longitude [-180, 180]
        return -90 <= lat <= 90 and -180 <= lon <= 180
    
    async def find_nearby_pois(
        self,
        coordinate: Coordinate,
        radius_meters: int = 5000,
        poi_type: str = "restaurant"
    ) -> List[Dict]:
        """Find nearby POIs using Google Places API"""
        if not self.google_maps_key:
            logger.warning("Google Maps API key not configured, returning mock POIs")
            return self._mock_nearby_pois(coordinate, poi_type)
        
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    f"{self.base_url}/place/nearbysearch/json",
                    params={
                        "location": f"{coordinate.latitude},{coordinate.longitude}",
                        "radius": radius_meters,
                        "type": poi_type,
                        "key": self.google_maps_key
                    }
                )
                response.raise_for_status()
                data = response.json()
                
                if data.get("status") != "OK":
                    logger.warning(f"Places API error: {data.get('status')}")
                    return []
                
                return [
                    {
                        "id": place["place_id"],
                        "name": place.get("name", "Unknown"),
                        "latitude": place["geometry"]["location"]["lat"],
                        "longitude": place["geometry"]["location"]["lng"],
                        "address": place.get("vicinity", ""),
                        "rating": place.get("rating", 0),
                        "type": poi_type
                    }
                    for place in data.get("results", [])[:10]
                ]
        except httpx.HTTPError as e:
            logger.error(f"Places API error: {e}")
            return []
    
    @staticmethod
    def _haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        """Calculate distance between two coordinates in kilometers"""
        R = 6371  # Earth's radius in km
        
        lat1_rad = math.radians(lat1)
        lat2_rad = math.radians(lat2)
        delta_lat = math.radians(lat2 - lat1)
        delta_lon = math.radians(lon2 - lon1)
        
        a = math.sin(delta_lat / 2) ** 2 + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(delta_lon / 2) ** 2
        c = 2 * math.asin(math.sqrt(a))
        
        return R * c
    
    @staticmethod
    def _mock_geocode(address: str) -> Coordinate:
        """Mock geocoding for testing without API key"""
        # Simple hash-based mock for consistent results
        hash_val = hash(address)
        lat = 20 + (hash_val % 60)  # 20-79
        lon = -100 + (hash_val % 120)  # -100 to 20
        return Coordinate(latitude=float(lat), longitude=float(lon))
    
    @staticmethod
    def _mock_route_calculation(from_coord: Coordinate, to_coord: Coordinate, mode: str) -> Dict:
        """Mock route calculation for testing without API key"""
        distance = MapBuilderService._haversine_distance(
            from_coord.latitude, from_coord.longitude,
            to_coord.latitude, to_coord.longitude
        )
        
        # Rough estimate: 60 km/h for driving, 5 km/h for walking
        speed = 60 if mode == "driving" else 5
        duration_minutes = int((distance / speed) * 60)
        
        return {
            "distance_km": distance,
            "duration_minutes": max(5, duration_minutes),
            "steps": 1
        }
    
    @staticmethod
    def _mock_nearby_pois(coordinate: Coordinate, poi_type: str) -> List[Dict]:
        """Mock nearby POIs for testing without API key"""
        mock_pois = {
            "restaurant": [
                {"id": "rest_1", "name": "Local Bistro", "latitude": coordinate.latitude + 0.01, "longitude": coordinate.longitude + 0.01, "address": "123 Main St", "rating": 4.5, "type": "restaurant"},
                {"id": "rest_2", "name": "Scenic Cafe", "latitude": coordinate.latitude - 0.01, "longitude": coordinate.longitude + 0.01, "address": "456 Park Ave", "rating": 4.2, "type": "restaurant"},
            ],
            "attraction": [
                {"id": "attr_1", "name": "Historic Museum", "latitude": coordinate.latitude + 0.02, "longitude": coordinate.longitude, "address": "789 Museum Rd", "rating": 4.7, "type": "attraction"},
                {"id": "attr_2", "name": "City Park", "latitude": coordinate.latitude, "longitude": coordinate.longitude + 0.02, "address": "Park Area", "rating": 4.3, "type": "attraction"},
            ]
        }
        return mock_pois.get(poi_type, [])
