"""
Trip schemas for request/response validation
"""

from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
from datetime import date

from backend.models.trip import TripStatus


def _tidy_name(value: Optional[str]) -> Optional[str]:
    """"trip to dubai" -> "Trip to dubai". Text with any capitals is left as typed."""
    if value and value == value.lower():
        return value[0].upper() + value[1:]
    return value


_PLACE_PARTICLES = {"de", "da", "do", "dos", "das", "del", "la", "le", "les", "of", "the", "and", "on", "upon", "am", "im"}


def _tidy_place(value: Optional[str]) -> Optional[str]:
    """"dubai" -> "Dubai", "new york, usa" -> "New York, USA". Text with any capitals is left as typed."""
    if not value or value != value.lower():
        return value
    parts = []
    for i, part in enumerate(value.split(",")):
        word = part.strip()
        if i > 0 and len(word) <= 3:  # country codes: usa, uk, uae
            tidied = word.upper()
        else:
            tidied = " ".join(
                w if j and w in _PLACE_PARTICLES else w[:1].upper() + w[1:]
                for j, w in enumerate(word.split(" "))
            )
        parts.append(tidied)
    return ", ".join(parts)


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
    # "   " must not pass the length check as a three-character name.
    model_config = {"str_strip_whitespace": True}
    name: str = Field(..., example="Europe Summer Trip", min_length=3, max_length=100)
    start_date: date = Field(..., example="2024-07-01")
    end_date: date = Field(..., example="2024-07-15")
    
    # Support both singular destination (simple form) and multiple destinations
    destination: Optional[str] = Field(None, example="Bali, Indonesia")
    destinations: Optional[List[str]] = Field(None, example=["Paris, France", "Rome, Italy"])
    
    origin: Optional[str] = Field(None, example="New York, USA")
    description: Optional[str] = Field(None, example="A wonderful summer adventure")
    budget: Optional[float] = Field(None, ge=0, example=5000.0)
    constraints: Optional[TripConstraints] = None
    
    @field_validator('name')
    @classmethod
    def tidy_name(cls, value):
        return _tidy_name(value)

    @field_validator('destination', 'origin')
    @classmethod
    def tidy_place(cls, value):
        return _tidy_place(value)

    @field_validator('end_date')
    @classmethod
    def validate_dates(cls, end_date, info):
        """Validate that end_date is after start_date"""
        if 'start_date' in info.data:
            start_date = info.data['start_date']
            if end_date < start_date:
                raise ValueError('end_date cannot be before start_date')
        return end_date
    
    @field_validator('destinations')
    @classmethod
    def validate_destinations_field(cls, destinations, info):
        """Convert single destination to list, or validate destinations list"""
        # If destinations is provided, validate it
        if destinations:
            if len(destinations) > 10:
                raise ValueError('Maximum 10 destinations allowed')
            for dest in destinations:
                if len(dest.strip()) < 2:
                    raise ValueError('Each destination must be at least 2 characters')
            return [_tidy_place(d) for d in destinations]
        
        # If destinations is not provided, check for single destination field
        destination = info.data.get('destination')
        if destination:
            if len(destination.strip()) < 2:
                raise ValueError('Destination must be at least 2 characters')
            return [destination.strip()]
        
        # If neither is provided, this will be caught by the endpoint validation
        return None


class UpdateTripRequest(BaseModel):
    """Update trip request schema"""
    model_config = {"str_strip_whitespace": True}
    name: Optional[str] = Field(None, min_length=3, max_length=100)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    origin: Optional[str] = None
    destination: Optional[str] = None
    destinations: Optional[List[str]] = Field(None, max_length=10)
    description: Optional[str] = None
    budget: Optional[float] = Field(None, ge=0)
    constraints: Optional[TripConstraints] = None
    is_public: Optional[bool] = None
    status: Optional[TripStatus] = None

    @field_validator('name')
    @classmethod
    def tidy_name(cls, value):
        return _tidy_name(value)

    @field_validator('destination', 'origin')
    @classmethod
    def tidy_place(cls, value):
        return _tidy_place(value)

    @field_validator('destinations')
    @classmethod
    def tidy_places(cls, value):
        return [_tidy_place(d) for d in value] if value else value


class TripResponse(BaseModel):
    """Trip response schema"""
    id: str
    name: str
    start_date: str  # Serialize as string for JSON compatibility
    end_date: str    # Serialize as string for JSON compatibility
    origin: str
    destinations: List[str]
    description: Optional[str] = None
    budget: Optional[float] = None
    constraints: Optional[dict] = None
    owner_id: str
    owner_email: str
    status: TripStatus
    is_public: bool
    share_token: Optional[str] = None
    share_settings: Optional[dict] = None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True
