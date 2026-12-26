"""
Trip model for MongoDB using Beanie
"""

from beanie import Document
from pydantic import Field
from datetime import datetime
from typing import Optional, List
from enum import Enum


class TripStatus(str, Enum):
    """Trip status enumeration"""
    DRAFT = "draft"
    COLLECTING_RESPONSES = "collecting_responses"
    GENERATING_ITINERARY = "generating_itinerary"
    # Statuses the owner picks on the edit page.
    PLANNING = "planning"
    CONFIRMED = "confirmed"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


def status_for_dates(status: TripStatus, end_date: Optional[datetime], today=None) -> TripStatus:
    """Dates decide whether a trip is over: once it has ended it reads Completed, and a trip that
    hasn't ended can't be Completed. Cancelled always stands. (UTC day; the app's badges use local time.)"""
    if status == TripStatus.CANCELLED or end_date is None:
        return status
    if end_date.date() < (today or datetime.utcnow().date()):
        return TripStatus.COMPLETED
    return TripStatus.PLANNING if status == TripStatus.COMPLETED else status


class Trip(Document):
    """Trip document model"""
    
    name: str
    start_date: datetime
    end_date: datetime
    origin: str
    destinations: List[str]
    description: Optional[str] = None
    budget: Optional[float] = None
    constraints: Optional[dict] = None
    owner_id: str
    owner_email: str
    status: TripStatus = TripStatus.DRAFT
    
    # Sharing settings
    is_public: bool = False
    share_token: Optional[str] = None
    share_password_hash: Optional[str] = None
    share_settings: Optional[dict] = Field(default_factory=lambda: {
        "allow_viewing": True,
        "allow_downloading": False,
        "requires_password": False,
        "password": None
    })
    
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
    
    def to_dict(self):
        """Convert Trip to dictionary with proper serialization"""
        safe_share_settings = None
        if self.share_settings is not None:
            safe_share_settings = {
                key: value
                for key, value in self.share_settings.items()
                if key != "password"
            }
        return {
            "id": str(self.id),
            "name": self.name,
            "start_date": self.start_date.isoformat() if self.start_date else None,
            "end_date": self.end_date.isoformat() if self.end_date else None,
            "origin": self.origin,
            "destinations": self.destinations,
            "description": self.description,
            "budget": self.budget,
            "constraints": self.constraints,
            "owner_id": self.owner_id,
            "owner_email": self.owner_email,
            "status": status_for_dates(self.status, self.end_date),
            "is_public": self.is_public,
            "share_token": self.share_token,
            "share_settings": safe_share_settings,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
