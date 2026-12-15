"""
Participant schemas for request/response validation
"""

from pydantic import BaseModel, Field
from backend.utils.validators import LowerEmail
from typing import Optional, Literal


class CreateParticipantRequest(BaseModel):
    """Create participant request schema"""
    name: str = Field(..., example="John Doe")
    email: LowerEmail = Field(..., example="john@example.com")
    trip_id: str
    role: Literal["member"] = Field(default="member", example="member")


class ParticipantResponse(BaseModel):
    """Participant response schema"""
    id: str
    name: str
    email: str
    trip_id: str
    user_id: Optional[str] = None
    role: str
    status: str
    joined_at: Optional[str] = None
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True
