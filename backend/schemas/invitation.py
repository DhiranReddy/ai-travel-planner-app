"""
Invitation Pydantic schemas for validation
"""

from pydantic import BaseModel, EmailStr
from typing import Optional
from uuid import UUID
from datetime import datetime


class SendInvitationRequest(BaseModel):
    """Schema for sending an invitation"""
    trip_id: UUID
    email: EmailStr
    name: str
    message: Optional[str] = None


class InvitationResponse(BaseModel):
    """Schema for invitation response"""
    id: UUID
    trip_id: UUID
    email: str
    name: str
    token: str
    status: str
    message: Optional[str] = None
    created_at: str
    expires_at: str
    accepted_at: Optional[str] = None
    
    class Config:
        from_attributes = True


class AcceptInvitationRequest(BaseModel):
    """Schema for accepting an invitation"""
    user_id: Optional[UUID] = None  # If user is already registered


class InvitationWithTripDetails(BaseModel):
    """Schema for invitation with trip details"""
    invitation: InvitationResponse
    trip_name: str
    trip_start_date: str
    trip_end_date: str
    trip_destinations: list
    invited_by_name: str
