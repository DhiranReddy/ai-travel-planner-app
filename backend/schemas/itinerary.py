"""
Itinerary schemas for request/response validation
"""

from pydantic import BaseModel
from typing import Dict, Any, Optional, List
from uuid import UUID


class ItineraryResponse(BaseModel):
    """Itinerary response schema"""
    id: str
    trip_id: str
    version: int
    daily_schedule: List[Dict[str, Any]]
    accommodations: Optional[List[Dict[str, Any]]] = None
    transportation: Optional[List[Dict[str, Any]]] = None
    estimated_cost: Optional[Dict[str, Any]] = None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True
