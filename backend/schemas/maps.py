"""Maps schemas for trip location mapping."""

from pydantic import BaseModel
from typing import List, Optional


class TripMapLocation(BaseModel):
    name: str
    kind: str
    day: Optional[int] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    map_url: Optional[str] = None


class TripMapResponse(BaseModel):
    trip_id: str
    trip_name: str
    has_coordinates: bool
    locations: List[TripMapLocation]
