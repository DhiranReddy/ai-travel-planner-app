"""
Trip schemas for request/response validation
"""

from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List
from datetime import date
from uuid import UUID

from models.trip import TripStatus


class TripConstraints(BaseModel):
    """Trip constraints schema"""
    max_budget: Optional[float] = None
    travel_style: Optional[str] = None
    pace: Optional[str] = None
    accessibility: Optional[List[str]] = None
    dietary_restrictions: Optional[List[str]] = None
    other: Optional[str] = None


class CreateTripRequest(BaseModel):
    """Create trip request schema"""
    name: str = Field(..., example="Europe Summer Trip")
    start_date: date = Field(..., example="2024-07-01")
    end_date: date = Field(..., example="2024-07-15")
    origin: str = Field(..., example="New York, USA")
    destinations: List[str] = Field(..., example=["Paris, France", "Rome, Italy", "Barcelona, Spain"])
    constraints: Optional[TripConstraints] = None
    owner_email: EmailStr = Field(..., example="owner@example.com")


class UpdateTripRequest(BaseModel):
    """Update trip request schema"""
    name: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    origin: Optional[str] = None
    destinations: Optional[List[str]] = None
    constraints: Optional[TripConstraints] = None


class TripResponse(BaseModel):
    """Trip response schema"""
    id: UUID
    name: str
    start_date: date
    end_date: date
    origin: str
    destinations: List[str]
    constraints: Optional[dict] = None
    owner_id: str
    owner_email: str
    status: TripStatus
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True
