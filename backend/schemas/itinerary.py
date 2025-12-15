"""
Itinerary schemas for request/response validation
"""

from pydantic import BaseModel
from typing import Dict, Any, Optional
from uuid import UUID


class ItineraryResponse(BaseModel):
    """Itinerary response schema"""
    id: UUID
    trip_id: UUID
    version: int
    daily_schedule: Dict[str, Any]
    accommodations: Optional[Dict[str, Any]] = None
    transportation: Optional[Dict[str, Any]] = None
    estimated_cost: Optional[Dict[str, Any]] = None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True
