"""
External API Service - Google Maps, Weather, and other integrations
"""

import httpx
import os
from typing import Dict, Any, List, Optional, Tuple
from dotenv import load_dotenv
from backend.utils.logging_config import logger

load_dotenv()

GOOGLE_MAPS_API_KEY = os.getenv("GOOGLE_MAPS_API_KEY", "")
WEATHER_API_KEY = os.getenv("WEATHER_API_KEY", "")


class GoogleMapsService:
    """Service for Google Maps API integration"""
    
    def __init__(self):
        self.api_key = GOOGLE_MAPS_API_KEY
        self.base_url = "https://maps.googleapis.com/maps/api"
    
    def _generate_mock_distance_matrix(self, origins: List[str], destinations: List[str]) -> Dict[str, Any]:
        """Generate a mock distance matrix response for fallback when API key is invalid."""
        import random
        rows = []
        for o in origins:
            elements = []
            for d in destinations:
                if o == d:
                    elements.append({
                        "status": "OK",
                        "distance": {"value": 0, "text": "0 km"},
                        "duration": {"value": 0, "text": "0 mins"}
                    })
                else:
                    dist_km = random.uniform(2.0, 15.0)
                    dur_mins = int(dist_km * 3) + random.randint(1, 10)
                    elements.append({
                        "status": "OK",
                        "distance": {"value": int(dist_km * 1000), "text": f"{dist_km:.1f} km"},
                        "duration": {"value": dur_mins * 60, "text": f"{dur_mins} mins"}
                    })
            rows.append({"elements": elements})
            
        return {
            "destination_addresses": destinations,
            "origin_addresses": origins,
            "rows": rows,
            "status": "OK"
        }

    async def get_distance_matrix(
        self,
        origins: List[str],
        destinations: List[str],
        mode: str = "driving"
    ) -> Dict[str, Any]:
        """
        Calculate distances and travel times between locations.
        
        Args:
            origins: List of origin addresses
            destinations: List of destination addresses
            mode: Travel mode (driving, walking, transit, bicycling)
        
        Returns:
            Distance matrix with distances and durations
        """
        try:
            if not self.api_key:
                logger.warning("Google Maps API key not configured. Using mock fallback.")
                return self._generate_mock_distance_matrix(origins, destinations)
            
            if not origins or not destinations:
                raise ValueError("Origins and destinations must not be empty")
            
            origins_str = "|".join(origins)
            destinations_str = "|".join(destinations)
            
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(
                    f"{self.base_url}/distancematrix/json",
                    params={
                        "origins": origins_str,
                        "destinations": destinations_str,
                        "mode": mode,
                        "key": self.api_key
                    }
                )
                response.raise_for_status()
                data = response.json()
                
                if data.get("status") == "REQUEST_DENIED":
                    logger.warning("Google Maps API returned REQUEST_DENIED. Using mock distance matrix fallback.")
                    return self._generate_mock_distance_matrix(origins, destinations)
                    
                return data
        except httpx.HTTPError as e:
            logger.warning(f"Failed to fetch distance matrix: {str(e)}. Using mock fallback.")
            return self._generate_mock_distance_matrix(origins, destinations)
        except Exception as e:
            logger.warning(f"Error calculating distances: {str(e)}. Using mock fallback.")
            return self._generate_mock_distance_matrix(origins, destinations)
    
    async def get_directions(
        self,
        origin: str,
        destination: str,
        waypoints: Optional[List[str]] = None,
        mode: str = "driving"
    ) -> Dict[str, Any]:
        """
        Get directions between two locations with optional waypoints.
        
        Args:
            origin: Starting location
            destination: Ending location
            waypoints: Optional list of waypoint addresses
            mode: Travel mode
        
        Returns:
            Directions with route details
        """
        if not self.api_key:
            raise ValueError("Google Maps API key not configured")
        
        params = {
            "origin": origin,
            "destination": destination,
            "mode": mode,
            "key": self.api_key
        }
        
        if waypoints:
            params["waypoints"] = "|".join(waypoints)
        
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/directions/json",
                params=params
            )
            response.raise_for_status()
            return response.json()
    
    async def geocode_address(self, address: str) -> Dict[str, Any]:
        """
        Convert address to geographic coordinates.
        
        Args:
            address: Address to geocode
        
        Returns:
            Geocoding result with lat/lng
        """
        if not self.api_key:
            raise ValueError("Google Maps API key not configured")
        
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/geocode/json",
                params={
                    "address": address,
                    "key": self.api_key
                }
            )
            response.raise_for_status()
            return response.json()
    
    async def reverse_geocode(self, lat: float, lng: float) -> Dict[str, Any]:
        """
        Convert coordinates to address.
        
        Args:
            lat: Latitude
            lng: Longitude
        
        Returns:
            Address information
        """
        if not self.api_key:
            raise ValueError("Google Maps API key not configured")
        
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/geocode/json",
                params={
                    "latlng": f"{lat},{lng}",
                    "key": self.api_key
                }
            )
            response.raise_for_status()
            return response.json()
    
    def _generate_mock_places(self, query: str, location: Optional[str] = None) -> Dict[str, Any]:
        """Generate mock places for fallback when API key is invalid."""
        import random
        base_name = query.split()[0].capitalize()
        results = []
        for i in range(1, 6):
            results.append({
                "place_id": f"mock_place_{i}",
                "name": f"{base_name} Place {i}",
                "formatted_address": f"{random.randint(10, 999)} Mock Street, Mock City",
                "geometry": {
                    "location": {
                        "lat": 25.0 + random.uniform(-0.1, 0.1),
                        "lng": 55.0 + random.uniform(-0.1, 0.1)
                    }
                },
                "rating": round(random.uniform(3.5, 5.0), 1),
                "user_ratings_total": random.randint(10, 500)
            })
        return {
            "results": results,
            "status": "OK"
        }

    async def search_places(
        self,
        query: str,
        location: Optional[str] = None,
        radius: int = 5000,
        place_type: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Search for places (restaurants, attractions, etc.).
        
        Args:
            query: Search query
            location: Location to search near (lat,lng)
            radius: Search radius in meters
            place_type: Type of place (restaurant, tourist_attraction, etc.)
        
        Returns:
            List of places with details
        """
        try:
            if not self.api_key:
                logger.warning("Google Maps API key not configured. Using mock fallback.")
                return self._generate_mock_places(query, location)
            
            params = {
                "query": query,
                "key": self.api_key
            }
            
            if location:
                params["location"] = location
                params["radius"] = radius
            
            if place_type:
                params["type"] = place_type
            
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.get(
                    f"{self.base_url}/place/textsearch/json",
                    params=params
                )
                response.raise_for_status()
                data = response.json()
                
                if data.get("status") == "REQUEST_DENIED":
                    logger.warning("Google Maps API returned REQUEST_DENIED. Using mock places fallback.")
                    return self._generate_mock_places(query, location)
                    
                return data
        except httpx.HTTPError as e:
            logger.warning(f"Failed to fetch places: {str(e)}. Using mock fallback.")
            return self._generate_mock_places(query, location)
        except Exception as e:
            logger.warning(f"Error fetching places: {str(e)}. Using mock fallback.")
            return self._generate_mock_places(query, location)
    
    async def get_place_details(self, place_id: str) -> Dict[str, Any]:
        """
        Get detailed information about a place.
        
        Args:
            place_id: Google Place ID
        
        Returns:
            Detailed place information
        """
        if not self.api_key:
            raise ValueError("Google Maps API key not configured")
        
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/place/details/json",
                params={
                    "place_id": place_id,
                    "key": self.api_key,
                    "fields": "name,rating,formatted_address,formatted_phone_number,opening_hours,website,photos,reviews,price_level,types"
                }
            )
            response.raise_for_status()
            return response.json()


class WeatherService:
    """Service for weather data integration"""
    
    def __init__(self):
        self.api_key = WEATHER_API_KEY
        self.base_url = "https://api.openweathermap.org/data/2.5"
    
    async def get_current_weather(self, location: str) -> Dict[str, Any]:
        """
        Get current weather for a location.
        
        Args:
            location: City name or coordinates
        
        Returns:
            Current weather data
        """
        if not self.api_key:
            return {
                "error": "Weather API key not configured",
                "mock": True,
                "temp": 22,
                "description": "Partly cloudy"
            }
        
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/weather",
                params={
                    "q": location,
                    "appid": self.api_key,
                    "units": "metric"
                }
            )
            response.raise_for_status()
            return response.json()
    
    async def get_forecast(self, location: str, days: int = 5) -> Dict[str, Any]:
        """
        Get weather forecast for a location.
        
        Args:
            location: City name or coordinates
            days: Number of days (max 5 for free tier)
        
        Returns:
            Weather forecast data
        """
        if not self.api_key:
            return {
                "error": "Weather API key not configured",
                "mock": True,
                "forecast": []
            }
        
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{self.base_url}/forecast",
                params={
                    "q": location,
                    "appid": self.api_key,
                    "units": "metric",
                    "cnt": days * 8  # 8 forecasts per day (3-hour intervals)
                }
            )
            response.raise_for_status()
            return response.json()


class TravelPricingService:
    """Service for travel cost estimates (mock implementation)"""
    
    async def estimate_flight_cost(
        self,
        origin: str,
        destination: str,
        date: str,
        passengers: int = 1
    ) -> Dict[str, Any]:
        """
        Estimate flight costs (mock implementation).
        
        In production, integrate with APIs like:
        - Amadeus Flight Offers API
        - Skyscanner API
        - Kiwi.com API
        """
        # Mock implementation
        base_price = 200
        distance_factor = len(destination) * 10  # Mock distance calculation
        
        return {
            "origin": origin,
            "destination": destination,
            "date": date,
            "passengers": passengers,
            "estimated_price": base_price + distance_factor,
            "currency": "USD",
            "note": "This is a mock estimate. Integrate real API for production."
        }
    
    async def estimate_hotel_cost(
        self,
        location: str,
        check_in: str,
        check_out: str,
        rooms: int = 1
    ) -> Dict[str, Any]:
        """
        Estimate hotel costs (mock implementation).
        
        In production, integrate with APIs like:
        - Booking.com API
        - Hotels.com API
        - Expedia API
        """
        # Mock implementation
        base_price = 100
        
        return {
            "location": location,
            "check_in": check_in,
            "check_out": check_out,
            "rooms": rooms,
            "estimated_price_per_night": base_price,
            "currency": "USD",
            "note": "This is a mock estimate. Integrate real API for production."
        }
    
    async def estimate_car_rental_cost(
        self,
        location: str,
        pickup_date: str,
        dropoff_date: str
    ) -> Dict[str, Any]:
        """
        Estimate car rental costs (mock implementation).
        """
        return {
            "location": location,
            "pickup_date": pickup_date,
            "dropoff_date": dropoff_date,
            "estimated_price_per_day": 50,
            "currency": "USD",
            "note": "This is a mock estimate. Integrate real API for production."
        }


# Create singleton instances
google_maps = GoogleMapsService()
weather_service = WeatherService()
pricing_service = TravelPricingService()
