"""
Passport models – Digital travel passport with GPS-verified photo stamps.
"""

from beanie import Document
from pydantic import Field
from datetime import datetime
from typing import Optional, List


class PassportStamp(Document):
    """One verified photo stamp in a user's digital passport."""

    user_id: str
    trip_id: str
    file_id: Optional[str] = None        # Reference to the uploaded File document

    # Image: served by GET /passport/stamps/{id}/image (owner only; photos keep EXIF GPS)
    image_url: str
    storage_key: Optional[str] = None     # object key in file storage

    # GPS data (extracted from EXIF)
    latitude: float
    longitude: float

    # Reverse-geocoded location
    location_name: Optional[str] = None   # e.g. "Charminar, Hyderabad"
    city: Optional[str] = None
    country: Optional[str] = None

    date_taken: Optional[datetime] = None
    verified: bool = True                 # True = EXIF GPS was present

    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "passport_stamps"

    def to_dict(self) -> dict:
        return {
            "id": str(self.id),
            "user_id": self.user_id,
            "trip_id": self.trip_id,
            "file_id": self.file_id,
            "image_url": self.image_url,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "location_name": self.location_name,
            "city": self.city,
            "country": self.country,
            "date_taken": self.date_taken.isoformat() if self.date_taken else None,
            "verified": self.verified,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class DigitalPassport(Document):
    """Aggregate passport card data for a user."""

    user_id: str
    user_name: str
    user_avatar: Optional[str] = None
    share_token: Optional[str] = None

    # Stats
    total_countries: int = 0
    total_cities: int = 0
    total_trips: int = 0
    total_stamps: int = 0

    # Visited places
    countries_visited: List[str] = []
    cities_visited: List[str] = []

    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "digital_passports"

    def to_dict(self) -> dict:
        return {
            "id": str(self.id),
            "user_id": self.user_id,
            "user_name": self.user_name,
            "user_avatar": self.user_avatar,
            "total_countries": self.total_countries,
            "total_cities": self.total_cities,
            "total_trips": self.total_trips,
            "total_stamps": self.total_stamps,
            "countries_visited": self.countries_visited,
            "cities_visited": self.cities_visited,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
