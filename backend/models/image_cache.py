"""
ImageCache model – stores resolved image URLs keyed by search query.
"""

from beanie import Document
from pydantic import Field
from datetime import datetime, timedelta
from typing import Optional


class ImageCache(Document):
    """Cached image record: maps a search query → resolved CDN URL."""

    query: str          # normalised search query used for dedup
    image_url: str      # resolved, stable CDN URL (e.g. images.unsplash.com)
    source: str = "unsplash"
    created_at: datetime = Field(default_factory=datetime.utcnow)
    expires_at: datetime = Field(
        default_factory=lambda: datetime.utcnow() + timedelta(days=7)
    )

    class Settings:
        name = "image_cache"

    def is_expired(self) -> bool:
        return datetime.utcnow() > self.expires_at
