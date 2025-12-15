"""
Itinerary model
"""

from sqlalchemy import Column, String, ForeignKey, JSON, Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid

from database import Base


class Itinerary(Base):
    """Itinerary database model"""
    __tablename__ = "itineraries"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    trip_id = Column(UUID(as_uuid=True), ForeignKey("trips.id"), nullable=False)
    version = Column(Integer, nullable=False, default=1)
    daily_schedule = Column(JSON, nullable=False)
    accommodations = Column(JSON, nullable=True)
    transportation = Column(JSON, nullable=True)
    estimated_cost = Column(JSON, nullable=True)
    created_at = Column(String, default=lambda: datetime.utcnow().isoformat())
    updated_at = Column(String, default=lambda: datetime.utcnow().isoformat(), onupdate=lambda: datetime.utcnow().isoformat())

    # Relationships
    trip = relationship("Trip", back_populates="itineraries")
