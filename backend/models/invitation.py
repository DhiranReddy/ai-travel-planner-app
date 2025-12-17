"""
Invitation model for MongoDB using Beanie
"""

from beanie import Document, Indexed
from pydantic import Field, EmailStr
from datetime import datetime
from typing import Optional
from enum import Enum
from bson import ObjectId


class InvitationStatus(str, Enum):
    """Invitation status enumeration"""
    PENDING = "pending"
    ACCEPTED = "accepted"
    DECLINED = "declined"
    EXPIRED = "expired"


class Invitation(Document):
    """Invitation document model"""
    
    trip_id: str  # Reference to Trip ID
    participant_id: Optional[str] = None  # Reference to Participant ID
    invited_by: str  # Reference to User ID
    
    # Invitee information
    email: EmailStr
    name: str
    
    # Invitation details
    token: Indexed(str, unique=True)
    status: InvitationStatus = InvitationStatus.PENDING
    message: Optional[str] = None
    
    # Timestamps
    created_at: datetime = Field(default_factory=datetime.utcnow)
    accepted_at: Optional[datetime] = None
    expires_at: datetime
    
    class Settings:
        name = "invitations"
        
    class Config:
        json_schema_extra = {
            "example": {
                "trip_id": "507f1f77bcf86cd799439011",
                "email": "friend@example.com",
                "name": "Friend Name",
                "token": "abc123token",
                "status": "pending"
            }
        }
    
    def is_expired(self) -> bool:
        """Check if invitation has expired"""
        return datetime.utcnow() > self.expires_at
        """Check if invitation is expired"""
        if self.status != InvitationStatus.PENDING:
            return False
        return datetime.fromisoformat(self.expires_at) < datetime.utcnow()
