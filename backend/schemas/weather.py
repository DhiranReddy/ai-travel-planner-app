"""
Weather Schemas
"""
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class WeatherForecastResponse(BaseModel):
    """Single day weather forecast"""
    id: str
    trip_id: str
    destination: str
    date: str
    temp_min: float
    temp_max: float
    temp_avg: float
    condition: str
    description: str
    icon: str
    humidity: Optional[int]
    wind_speed: Optional[float]
    precipitation: Optional[float]
    uv_index: Optional[int]
    cached_at: datetime
    
    class Config:
        from_attributes = True


class TripWeatherSummary(BaseModel):
    """Weather summary for entire trip"""
    trip_id: str
    destinations: List[str]
    forecasts: List[WeatherForecastResponse]
    overall_condition: str  # "mostly_sunny", "mixed", "mostly_rainy", etc.
    avg_temp: float
    warning: Optional[str] = None  # e.g., "Heavy rain expected on 3 days"
