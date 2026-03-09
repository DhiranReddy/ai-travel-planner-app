"""
Weather Data Model
Caches weather forecasts for trip destinations
"""
from datetime import datetime
from typing import Optional, List
from beanie import Document
from pydantic import Field


class DailyForecast(Document):
    """Weather forecast for a single day at a destination"""
    trip_id: str = Field(..., description="Associated trip ID")
    destination: str = Field(..., description="Destination name")
    date: str = Field(..., description="Forecast date (YYYY-MM-DD)")
    
    # Temperature (Celsius)
    temp_min: float = Field(..., description="Minimum temperature")
    temp_max: float = Field(..., description="Maximum temperature")
    temp_avg: float = Field(..., description="Average temperature")
    
    # Weather conditions
    condition: str = Field(..., description="Weather condition (e.g., 'Clear', 'Rain', 'Snow')")
    description: str = Field(..., description="Detailed description")
    icon: str = Field(..., description="Weather icon code")
    
    # Additional data
    humidity: Optional[int] = Field(None, description="Humidity percentage")
    wind_speed: Optional[float] = Field(None, description="Wind speed (m/s)")
    precipitation: Optional[float] = Field(None, description="Precipitation probability (0-100)")
    uv_index: Optional[int] = Field(None, description="UV index")
    
    # Metadata
    cached_at: datetime = Field(default_factory=datetime.utcnow)
    
    class Settings:
        name = "weather_forecasts"
        indexes = [
            "trip_id",
            "destination",
            "date",
            [("trip_id", 1), ("date", 1)],
            [("cached_at", 1)],  # For cache expiration
        ]
    
    def to_dict(self) -> dict:
        """Convert to dictionary"""
        return {
            "id": str(self.id),
            "trip_id": self.trip_id,
            "destination": self.destination,
            "date": self.date,
            "temp_min": self.temp_min,
            "temp_max": self.temp_max,
            "temp_avg": self.temp_avg,
            "condition": self.condition,
            "description": self.description,
            "icon": self.icon,
            "humidity": self.humidity,
            "wind_speed": self.wind_speed,
            "precipitation": self.precipitation,
            "uv_index": self.uv_index,
            "cached_at": self.cached_at.isoformat() if self.cached_at else None,
        }
