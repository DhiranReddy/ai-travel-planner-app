"""
Itinerary model for MongoDB using Beanie
"""

from beanie import Document
from pydantic import Field
from datetime import datetime
from typing import Optional, Dict, Any, List
from bson import ObjectId


class Itinerary(Document):
    """Itinerary document model"""
    
    trip_id: str  # Reference to Trip ID
    version: int = 1
    daily_schedule: List[Dict[str, Any]] = []  # Day-by-day schedule as a list
    accommodations: Optional[List[Dict[str, Any]]] = None
    transportation: Optional[List[Dict[str, Any]]] = None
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
                "daily_schedule": [
                    {
                        "day": 1,
                        "date": "2025-07-01",
                        "activities": [
                            {"time": "09:00", "activity": "Visit Eiffel Tower", "location": "Paris"}
                        ],
                        "estimatedBudget": 120
                    }
                ]
            }
        }
    
    def to_dict(self):
        """Convert Itinerary to dictionary with proper serialization"""
        return {
            "id": str(self.id),
            "trip_id": self.trip_id,
            "version": self.version,
            "daily_schedule": self.daily_schedule,
            "accommodations": self.accommodations,
            "transportation": self.transportation,
            "estimated_cost": self.estimated_cost,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }

