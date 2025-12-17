"""
Participant model for MongoDB using Beanie
"""

from beanie import Document
from pydantic import Field, EmailStr
from datetime import datetime
from typing import Optional
from bson import ObjectId


class Participant(Document):
    """Participant document model"""
    
    name: str
    email: EmailStr
    trip_id: str  # Reference to Trip ID
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    class Settings:
        name = "participants"
        
    class Config:
        json_schema_extra = {
            "example": {
                "name": "John Doe",
                "email": "john@example.com",
                "trip_id": "507f1f77bcf86cd799439011"
            }
        }
