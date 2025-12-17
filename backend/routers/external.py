"""
External API router - Provides access to external services
"""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from typing import List, Optional
from datetime import date

from services.external_api_service import google_maps, weather_service, pricing_service
from dependencies.auth import get_current_user
from models.user import User

router = APIRouter()


# Request/Response Models
class DistanceMatrixRequest(BaseModel):
    """Request for distance matrix calculation"""
    origins: List[str]
    destinations: List[str]
    mode: str = "driving"  # driving, walking, transit, bicycling


class DirectionsRequest(BaseModel):
    """Request for directions"""
    origin: str
    destination: str
    waypoints: Optional[List[str]] = None
    mode: str = "driving"


class PlaceSearchRequest(BaseModel):
    """Request for place search"""
    query: str
    location: Optional[str] = None  # "lat,lng"
    radius: int = 5000
    place_type: Optional[str] = None  # restaurant, tourist_attraction, etc.


class WeatherRequest(BaseModel):
    """Request for weather information"""
    location: str


class FlightEstimateRequest(BaseModel):
    """Request for flight cost estimate"""
    origin: str
    destination: str
    date: str
    passengers: int = 1


class HotelEstimateRequest(BaseModel):
    """Request for hotel cost estimate"""
    location: str
    check_in: str
    check_out: str
    rooms: int = 1


class CarRentalEstimateRequest(BaseModel):
    """Request for car rental cost estimate"""
    location: str
    pickup_date: str
    dropoff_date: str


@router.post("/maps/distance-matrix")
async def calculate_distance_matrix(
    request: DistanceMatrixRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Calculate distances and travel times between multiple locations.
    
    Useful for optimizing multi-destination itineraries.
    """
    try:
        result = await google_maps.get_distance_matrix(
            origins=request.origins,
            destinations=request.destinations,
            mode=request.mode
        )
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error calculating distances: {str(e)}"
        )


@router.post("/maps/directions")
async def get_directions(
    request: DirectionsRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Get detailed directions between locations with optional waypoints.
    
    Returns step-by-step navigation instructions.
    """
    try:
        result = await google_maps.get_directions(
            origin=request.origin,
            destination=request.destination,
            waypoints=request.waypoints,
            mode=request.mode
        )
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error getting directions: {str(e)}"
        )


@router.get("/maps/geocode")
async def geocode_address(
    address: str,
    current_user: User = Depends(get_current_user)
):
    """
    Convert an address to geographic coordinates (latitude/longitude).
    """
    try:
        result = await google_maps.geocode_address(address)
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error geocoding address: {str(e)}"
        )


@router.get("/maps/reverse-geocode")
async def reverse_geocode(
    lat: float,
    lng: float,
    current_user: User = Depends(get_current_user)
):
    """
    Convert coordinates to an address.
    """
    try:
        result = await google_maps.reverse_geocode(lat, lng)
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error reverse geocoding: {str(e)}"
        )


@router.post("/places/search")
async def search_places(
    request: PlaceSearchRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Search for places like restaurants, attractions, hotels, etc.
    
    - **query**: What to search for (e.g., "Italian restaurants")
    - **location**: Optional lat,lng to search near
    - **radius**: Search radius in meters (default 5000)
    - **place_type**: Optional type filter (restaurant, tourist_attraction, etc.)
    """
    try:
        result = await google_maps.search_places(
            query=request.query,
            location=request.location,
            radius=request.radius,
            place_type=request.place_type
        )
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error searching places: {str(e)}"
        )


@router.get("/places/{place_id}")
async def get_place_details(
    place_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Get detailed information about a specific place.
    
    Includes photos, reviews, opening hours, contact info, etc.
    """
    try:
        result = await google_maps.get_place_details(place_id)
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error getting place details: {str(e)}"
        )


@router.post("/weather/current")
async def get_current_weather(
    request: WeatherRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Get current weather for a location.
    
    - **location**: City name or coordinates
    """
    try:
        result = await weather_service.get_current_weather(request.location)
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error getting weather: {str(e)}"
        )


@router.post("/weather/forecast")
async def get_weather_forecast(
    request: WeatherRequest,
    days: int = 5,
    current_user: User = Depends(get_current_user)
):
    """
    Get weather forecast for a location.
    
    - **location**: City name or coordinates
    - **days**: Number of days to forecast (max 5)
    """
    try:
        result = await weather_service.get_forecast(request.location, days)
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error getting forecast: {str(e)}"
        )


@router.post("/pricing/flight-estimate")
async def estimate_flight_cost(
    request: FlightEstimateRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Get estimated flight costs (mock implementation).
    
    Note: This is a mock API. Integrate real flight APIs for production.
    """
    try:
        result = await pricing_service.estimate_flight_cost(
            origin=request.origin,
            destination=request.destination,
            date=request.date,
            passengers=request.passengers
        )
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error estimating flight cost: {str(e)}"
        )


@router.post("/pricing/hotel-estimate")
async def estimate_hotel_cost(
    request: HotelEstimateRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Get estimated hotel costs (mock implementation).
    
    Note: This is a mock API. Integrate real hotel APIs for production.
    """
    try:
        result = await pricing_service.estimate_hotel_cost(
            location=request.location,
            check_in=request.check_in,
            check_out=request.check_out,
            rooms=request.rooms
        )
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error estimating hotel cost: {str(e)}"
        )


@router.post("/pricing/car-rental-estimate")
async def estimate_car_rental_cost(
    request: CarRentalEstimateRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Get estimated car rental costs (mock implementation).
    
    Note: This is a mock API. Integrate real car rental APIs for production.
    """
    try:
        result = await pricing_service.estimate_car_rental_cost(
            location=request.location,
            pickup_date=request.pickup_date,
            dropoff_date=request.dropoff_date
        )
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error estimating car rental cost: {str(e)}"
        )
