"""
Trip schemas for request/response validation
"""

from pydantic import BaseModel, EmailStr, Field, field_validator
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
    name: str = Field(..., example="Europe Summer Trip", min_length=3, max_length=100)
    start_date: date = Field(..., example="2024-07-01")
    end_date: date = Field(..., example="2024-07-15")
    origin: str = Field(..., example="New York, USA", min_length=3, max_length=200)
    destinations: List[str] = Field(..., example=["Paris, France", "Rome, Italy", "Barcelona, Spain"], min_length=1, max_length=10)
    constraints: Optional[TripConstraints] = None
    owner_email: EmailStr = Field(..., example="owner@example.com")
    
    @field_validator('end_date')
    @classmethod
    def validate_dates(cls, end_date, info):
        """Validate that end_date is after start_date"""
        if 'start_date' in info.data:
            start_date = info.data['start_date']
            if end_date <= start_date:
                raise ValueError('end_date must be after start_date')
        return end_date
    
    @field_validator('destinations')
    @classmethod
    def validate_destinations(cls, destinations):
        """Validate destinations list"""
        if not destinations:
            raise ValueError('At least one destination is required')
        if len(destinations) > 10:
            raise ValueError('Maximum 10 destinations allowed')
        for dest in destinations:
            if len(dest.strip()) < 3:
                raise ValueError('Each destination must be at least 3 characters')
        return destinations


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
