"""
Participant schemas for request/response validation
"""

from pydantic import BaseModel, EmailStr, Field
from uuid import UUID


class CreateParticipantRequest(BaseModel):
    """Create participant request schema"""
    name: str = Field(..., example="John Doe")
    email: EmailStr = Field(..., example="john@example.com")
    trip_id: UUID


class ParticipantResponse(BaseModel):
    """Participant response schema"""
    id: UUID
    name: str
    email: str
    trip_id: UUID
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True
