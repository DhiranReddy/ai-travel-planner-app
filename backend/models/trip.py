"""
Trip model for MongoDB using Beanie
"""

from beanie import Document, Link
from pydantic import Field
from datetime import datetime, date
from typing import Optional, List
from enum import Enum
from bson import ObjectId


class TripStatus(str, Enum):
    """Trip status enumeration"""
    DRAFT = "draft"
    COLLECTING_RESPONSES = "collecting_responses"
    GENERATING_ITINERARY = "generating_itinerary"
    COMPLETED = "completed"


class Trip(Document):
    """Trip document model"""
    
    name: str
    start_date: date
    end_date: date
    origin: str
    destinations: List[str]
    constraints: Optional[dict] = None
    owner_id: str
    owner_email: str
    status: TripStatus = TripStatus.DRAFT
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    class Settings:
        name = "trips"
        
    class Config:
        json_schema_extra = {
            "example": {
                "name": "Summer Europe Trip",
                "start_date": "2025-07-01",
                "end_date": "2025-07-15",
                "origin": "New York",
                "destinations": ["Paris", "Rome", "Barcelona"],
                "status": "draft"
            }
        }
