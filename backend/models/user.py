"""
User model for MongoDB using Beanie
"""

from beanie import Document, Indexed
from pydantic import BaseModel, EmailStr, Field
from datetime import datetime
from typing import Optional


class Hometown(BaseModel):
    """Where the person lives. Home isn't travel, and it is the default trip origin."""

    label: str                      # as shown, e.g. "Hyderabad, India"
    city: str = ""
    country: str = ""
    country_code: str = ""
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    verified: bool = False
    verified_via: Optional[str] = None  # "photo" | "selfie"
    verified_at: Optional[datetime] = None


class User(Document):
    """User document model"""
    
    email: Indexed(EmailStr, unique=True)
    hashed_password: str
    has_password: bool = True       # False for accounts made with Google until they set one
    auth_user_id: Optional[str] = None  # the shared auth service's user id, once linked
    name: str
    phone: Optional[str] = None
    avatar_url: Optional[str] = None
    currency_preference: str = 'USD'  # Default currency preference
    hometown: Optional[Hometown] = None
    is_active: bool = True
    is_verified: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    last_login: Optional[datetime] = None
    
    class Settings:
        name = "users"
        
    class Config:
        json_schema_extra = {
            "example": {
                "email": "user@example.com",
                "name": "John Doe",
                "phone": "+1234567890",
                "is_active": True
            }
        }
    
    def __repr__(self):
        return f"<User {self.email}>"
