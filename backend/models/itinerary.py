"""
Itinerary model for MongoDB using Beanie
"""

from beanie import Document
from pydantic import Field
from datetime import datetime
from typing import Optional, Dict, Any
from bson import ObjectId


class Itinerary(Document):
    """Itinerary document model"""
    
    trip_id: str  # Reference to Trip ID
    version: int = 1
    daily_schedule: Dict[str, Any]  # Day-by-day schedule
    accommodations: Optional[Dict[str, Any]] = None
    transportation: Optional[Dict[str, Any]] = None
    estimated_cost: Optional[Dict[str, Any]] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    class Settings:
        name = "itineraries"
        
    class Config:
        json_schema_extra = {
            "example": {
                "trip_id": "507f1f77bcf86cd799439011",
                "version": 1,
                "daily_schedule": {"day1": [{"time": "09:00", "activity": "Visit Eiffel Tower"}]}
            }
        }
