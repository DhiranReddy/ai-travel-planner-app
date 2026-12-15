"""
Invitation Pydantic schemas for validation
"""

from pydantic import BaseModel, model_validator
from backend.utils.validators import LowerEmail
from typing import Optional, Any
from datetime import datetime


class SendInvitationRequest(BaseModel):
    """Schema for sending an invitation"""
    trip_id: str
    email: LowerEmail
    name: str
    message: Optional[str] = None


class InvitationResponse(BaseModel):
    """Schema for invitation response"""
    id: str
    trip_id: str
    email: str
    name: str
    token: str
    status: str
    message: Optional[str] = None
    created_at: str
    expires_at: str
    accepted_at: Optional[str] = None

    @model_validator(mode='before')
    @classmethod
    def coerce_fields(cls, values: Any) -> Any:
        # Support both Beanie documents and dicts
        if hasattr(values, '__dict__') or hasattr(values, 'model_fields'):
            # It's a Beanie document — convert to dict-like access
            def get(field: str):
                return getattr(values, field, None)
        else:
            def get(field: str):
                return values.get(field)

        def to_str(val: Any) -> Optional[str]:
            if val is None:
                return None
            if isinstance(val, datetime):
                return val.isoformat()
            return str(val)

        # Build a plain dict with coerced values
        raw_id = get('id') or get('_id')
        return {
            'id': to_str(raw_id),
            'trip_id': to_str(get('trip_id')),
            'email': get('email'),
            'name': get('name'),
            'token': get('token'),
            'status': str(getattr(get('status'), 'value', get('status'))) if get('status') is not None else None,
            'message': get('message'),
            'created_at': to_str(get('created_at')),
            'expires_at': to_str(get('expires_at')),
            'accepted_at': to_str(get('accepted_at')),
        }

    class Config:
        from_attributes = True


class AcceptInvitationRequest(BaseModel):
    """Schema for accepting an invitation"""
    user_id: Optional[str] = None  # If user is already registered


class TripBrief(BaseModel):
    """Minimal trip info embedded in invitation response"""
    id: str
    name: str
    destinations: list
    destination: Optional[str] = None
    origin: Optional[str] = None
    start_date: str
    end_date: str
    description: Optional[str] = None


class InvitationWithTripDetails(BaseModel):
    """Schema for invitation with trip details — matches frontend InvitationWithTrip"""
    id: str
    trip_id: str
    email: str
    name: str
    token: str
    status: str
    message: Optional[str] = None
    expires_at: str
    accepted_at: Optional[str] = None
    invited_by_name: str
    trip: TripBrief
