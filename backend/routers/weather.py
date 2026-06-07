"""
Weather Router - Weather forecasts for trips
"""
from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from bson import ObjectId
from bson.errors import InvalidId
from datetime import date, datetime, timedelta

from backend.models.trip import Trip
from backend.models.weather import DailyForecast
from backend.models.participant import Participant
from backend.schemas.weather import WeatherForecastResponse, TripWeatherSummary
from backend.services.weather_service import weather_service
from backend.dependencies.auth import get_current_user

router = APIRouter()


def _to_date(value) -> date:
    """Normalize trip date values (date, datetime, or ISO string) to date."""
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return datetime.fromisoformat(str(value)).date()


async def _can_access_trip(trip: Trip, current_user: dict) -> bool:
    """Trip owner and accepted participants can access weather data."""
    user_id = str(current_user.id)
    if trip.owner_id == user_id:
        return True

    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "$or": [{"user_id": user_id}, {"email": current_user.email}],
            "status": "accepted",
        }
    )
    return participant is not None


@router.get("/trip/{trip_id}", response_model=TripWeatherSummary)
async def get_trip_weather(
    trip_id: str,
    current_user: dict = Depends(get_current_user)
):
    """
    Get weather forecast for entire trip
    Fetches forecasts for all destinations across trip dates
    Results are cached for 24 hours
    """
    try:
        trip_obj_id = ObjectId(trip_id)
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    
    # Get trip details
    trip = await Trip.get(trip_obj_id)
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )

    if not await _can_access_trip(trip, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view weather for this trip"
        )
    
    # Get destinations from trip
    destinations = trip.destinations if hasattr(trip, 'destinations') and trip.destinations else [trip.destination]
    if not destinations or not destinations[0]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Trip has no destinations"
        )
    
    # Fetch weather forecasts
    forecasts = await weather_service.get_trip_weather(
        trip_id=trip_id,
        destinations=destinations,
        start_date=trip.start_date,
        end_date=trip.end_date
    )
    
    # Analyze weather patterns
    analysis = weather_service.analyze_trip_weather(forecasts)
    
    # Convert to response format
    forecast_responses = [
        WeatherForecastResponse(
            id=str(f.id),
            trip_id=f.trip_id,
            destination=f.destination,
            date=f.date,
            temp_min=f.temp_min,
            temp_max=f.temp_max,
            temp_avg=f.temp_avg,
            condition=f.condition,
            description=f.description,
            icon=f.icon,
            humidity=f.humidity,
            wind_speed=f.wind_speed,
            precipitation=f.precipitation,
            uv_index=f.uv_index,
            cached_at=f.cached_at
        )
        for f in forecasts
    ]

    if not forecast_responses:
        try:
            trip_start = _to_date(trip.start_date)
            if trip_start > (date.today() + timedelta(days=5)):
                analysis["warning"] = "OpenWeather provides short-range forecasts only. Try refreshing closer to your travel dates."
        except (TypeError, ValueError):
            # Keep analyzer output if trip dates cannot be parsed.
            pass
    
    return TripWeatherSummary(
        trip_id=trip_id,
        destinations=destinations,
        forecasts=forecast_responses,
        overall_condition=analysis["overall_condition"],
        avg_temp=analysis["avg_temp"],
        warning=analysis["warning"]
    )


@router.get("/destination/{destination}", response_model=List[WeatherForecastResponse])
async def get_destination_weather(
    destination: str,
    days: int = 7,
    current_user: dict = Depends(get_current_user)
):
    """
    Get weather forecast for a specific destination
    Useful for planning tools
    """
    from datetime import datetime, timedelta
    
    start_date = datetime.now().strftime("%Y-%m-%d")
    end_date = (datetime.now() + timedelta(days=days)).strftime("%Y-%m-%d")
    
    # Use a temporary trip_id for standalone destination queries
    temp_trip_id = f"temp_{destination}_{start_date}"
    
    forecasts = await weather_service.get_trip_weather(
        trip_id=temp_trip_id,
        destinations=[destination],
        start_date=start_date,
        end_date=end_date
    )
    
    return [
        WeatherForecastResponse(
            id=str(f.id),
            trip_id=f.trip_id,
            destination=f.destination,
            date=f.date,
            temp_min=f.temp_min,
            temp_max=f.temp_max,
            temp_avg=f.temp_avg,
            condition=f.condition,
            description=f.description,
            icon=f.icon,
            humidity=f.humidity,
            wind_speed=f.wind_speed,
            precipitation=f.precipitation,
            uv_index=f.uv_index,
            cached_at=f.cached_at
        )
        for f in forecasts
    ]


@router.delete("/cache/{trip_id}")
async def clear_weather_cache(
    trip_id: str,
    current_user: dict = Depends(get_current_user)
):
    """
    Clear cached weather data for a trip
    Forces fresh fetch on next request
    """
    try:
        trip_obj_id = ObjectId(trip_id)
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )

    trip = await Trip.get(trip_obj_id)
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )

    if trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only trip owner can clear weather cache"
        )

    result = await DailyForecast.find(DailyForecast.trip_id == trip_id).delete()
    return {
        "message": "Weather cache cleared",
        "deleted_count": result.deleted_count
    }
