"""
Trip model
"""

from sqlalchemy import Column, String, Date, Enum as SQLEnum, JSON
from sqlalchemy.dialects.postgresql import UUID, ARRAY
from sqlalchemy.orm import relationship
from datetime import datetime
import uuid
import enum

from database import Base


class TripStatus(str, enum.Enum):
    """Trip status enumeration"""
    DRAFT = "draft"
    COLLECTING_RESPONSES = "collecting_responses"
    GENERATING_ITINERARY = "generating_itinerary"
    COMPLETED = "completed"


class Trip(Base):
    """Trip database model"""
    __tablename__ = "trips"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    origin = Column(String, nullable=False)
    destinations = Column(ARRAY(String), nullable=False)
    constraints = Column(JSON, nullable=True)
    owner_id = Column(String, nullable=False)
    owner_email = Column(String, nullable=False)
    status = Column(SQLEnum(TripStatus), default=TripStatus.DRAFT, nullable=False)
    created_at = Column(String, default=lambda: datetime.utcnow().isoformat())
    updated_at = Column(String, default=lambda: datetime.utcnow().isoformat(), onupdate=lambda: datetime.utcnow().isoformat())

    # Relationships
    participants = relationship("Participant", back_populates="trip", cascade="all, delete-orphan")
    questionnaires = relationship("Questionnaire", back_populates="trip", cascade="all, delete-orphan")
    itineraries = relationship("Itinerary", back_populates="trip", cascade="all, delete-orphan")
