"""
Explore models – Published itineraries and user interactions for the community feed.
"""

from beanie import Document
from pymongo import IndexModel
from pydantic import Field
from datetime import datetime
from typing import Optional, List, Dict, Any
from enum import Enum


class PublishedItinerary(Document):
    """A snapshot of a trip itinerary published to the Explore community feed."""

    trip_id: str                          # Source trip reference
    user_id: str                          # Author
    user_name: str
    user_avatar: Optional[str] = None

    # Display metadata
    title: str
    destination: str                      # Primary destination (first in list)
    destinations: List[str] = []          # All destinations
    cover_image_url: Optional[str] = None
    description: Optional[str] = None

    # Itinerary snapshot
    daily_schedule: List[Dict[str, Any]] = []
    duration_days: int = 1
    budget_estimate: Optional[float] = None
    currency: str = "USD"

    # Discovery
    tags: List[str] = []

    # Engagement counters (denormalised for fast reads)
    likes_count: int = 0
    saves_count: int = 0
    views_count: int = 0

    is_featured: bool = False
    published_at: datetime = Field(default_factory=datetime.utcnow)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "published_itineraries"

    def to_dict(self) -> dict:
        return {
            "id": str(self.id),
            "trip_id": self.trip_id,
            "user_id": self.user_id,
            "user_name": self.user_name,
            "user_avatar": self.user_avatar,
            "title": self.title,
            "destination": self.destination,
            "destinations": self.destinations,
            "cover_image_url": self.cover_image_url,
            "description": self.description,
            "daily_schedule": self.daily_schedule,
            "duration_days": self.duration_days,
            "budget_estimate": self.budget_estimate,
            "currency": self.currency,
            "tags": self.tags,
            "likes_count": self.likes_count,
            "saves_count": self.saves_count,
            "views_count": self.views_count,
            "is_featured": self.is_featured,
            "published_at": self.published_at.isoformat() if self.published_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class InteractionType(str, Enum):
    LIKE = "like"
    SAVE = "save"


class ExploreInteraction(Document):
    """Tracks per-user like/save interactions on published itineraries."""

    user_id: str
    published_itinerary_id: str
    interaction_type: InteractionType
    created_at: datetime = Field(default_factory=datetime.utcnow)

    class Settings:
        name = "explore_interactions"
        # One like / one save per user per itinerary, even if a double click sends two requests.
        indexes = [
            IndexModel([("user_id", 1), ("published_itinerary_id", 1), ("interaction_type", 1)], unique=True),
        ]
