"""
Participant model for MongoDB using Beanie
"""

from beanie import Document
from pydantic import Field
from backend.utils.validators import LowerEmail
from datetime import datetime
from typing import Optional
from enum import Enum


class ParticipantRole(str, Enum):
    """Participant role enumeration"""
    OWNER = "owner"
    ADMIN = "admin"
    MEMBER = "member"


class ParticipantStatus(str, Enum):
    """Participant status enumeration"""
    INVITED = "invited"
    ACCEPTED = "accepted"
    DECLINED = "declined"


class Participant(Document):
    """Participant document model"""
    
    name: str
    email: LowerEmail
    trip_id: str  # Reference to Trip ID
    user_id: Optional[str] = None  # Reference to User ID (null for invited but not registered users)
    role: ParticipantRole = ParticipantRole.MEMBER
    status: ParticipantStatus = ParticipantStatus.INVITED
    joined_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    class Settings:
        name = "participants"
        
    class Config:
        json_schema_extra = {
            "example": {
                "name": "John Doe",
                "email": "john@example.com",
                "trip_id": "507f1f77bcf86cd799439011",
                "user_id": "507f1f77bcf86cd799439012",
                "role": "member",
                "status": "accepted"
            }
        }
    
    def to_dict(self):
        """Convert Participant to dictionary with proper serialization"""
        return {
            "id": str(self.id),
            "name": self.name,
            "email": self.email,
            "trip_id": self.trip_id,
            "user_id": self.user_id,
            "role": self.role,
            "status": self.status,
            "joined_at": self.joined_at.isoformat() if self.joined_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }

