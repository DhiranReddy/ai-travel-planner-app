"""
User Pydantic schemas for validation
"""

from pydantic import BaseModel, Field, validator
from backend.utils.validators import LowerEmail
from typing import Optional


class UserBase(BaseModel):
    """Base user schema"""
    email: LowerEmail
    name: str = Field(..., min_length=2, max_length=100)


class UserCreate(UserBase):
    """Schema for user registration"""
    password: str = Field(..., min_length=8, max_length=100)
    hometown: str = Field(..., min_length=2, max_length=120)
    
    @validator('password')
    def validate_password(cls, v):
        if not any(char.isdigit() for char in v):
            raise ValueError('Password must contain at least one digit')
        if not any(char.isupper() for char in v):
            raise ValueError('Password must contain at least one uppercase letter')
        if not any(char.islower() for char in v):
            raise ValueError('Password must contain at least one lowercase letter')
        return v


class UserLogin(BaseModel):
    """Schema for user login"""
    email: LowerEmail
    password: str


class UserUpdate(BaseModel):
    """Schema for user profile update"""
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    phone: Optional[str] = None
    avatar_url: Optional[str] = None
    currency_preference: Optional[str] = Field(None, pattern="^[A-Z]{3}$")


class ChangePassword(BaseModel):
    """Schema for password change"""
    current_password: str
    new_password: str = Field(..., min_length=8, max_length=100)
    
    @validator('new_password')
    def validate_password(cls, v):
        if not any(char.isdigit() for char in v):
            raise ValueError('Password must contain at least one digit')
        if not any(char.isupper() for char in v):
            raise ValueError('Password must contain at least one uppercase letter')
        if not any(char.islower() for char in v):
            raise ValueError('Password must contain at least one lowercase letter')
        return v


class PasswordResetRequest(BaseModel):
    """Schema for password reset request"""
    email: LowerEmail


class PasswordReset(BaseModel):
    """Schema for password reset"""
    token: str
    new_password: str = Field(..., min_length=8, max_length=100)


class HometownUpdate(BaseModel):
    """Where the person lives, as typed: "City" or "City, Country"."""
    place: str = Field(..., min_length=2, max_length=120)


class HometownResponse(BaseModel):
    label: str
    city: str = ""
    country: str = ""
    verified: bool = False
    verified_via: Optional[str] = None
    verified_at: Optional[str] = None


class UserResponse(UserBase):
    """Schema for user response"""
    id: str
    phone: Optional[str] = None
    avatar_url: Optional[str] = None
    currency_preference: str = 'USD'
    is_active: bool
    is_verified: bool
    created_at: str
    last_login: Optional[str] = None
    hometown: Optional[HometownResponse] = None
    has_password: bool = True

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    """Schema for token response"""
    access_token: Optional[str] = None
    token_type: str = "bearer"
    refresh_token: Optional[str] = None
    user: UserResponse


class RefreshRequest(BaseModel):
    """Native clients send the refresh token in the body; browsers use its cookie."""
    refresh_token: Optional[str] = None


class AuthSessionResponse(BaseModel):
    id: str
    created_at: str
    expires_at: str
    user_agent: Optional[str] = None
    ip_address: Optional[str] = None
    current: bool = False


class TokenData(BaseModel):
    """Schema for token data"""
    user_id: Optional[str] = None
    email: Optional[str] = None


class DeleteAccountRequest(BaseModel):
    """Deleting an account needs the current password, so a borrowed session can't do it.
    Accounts without one (made with Google) type their email instead."""
    password: Optional[str] = Field(None, min_length=1, max_length=100)
    confirm_email: Optional[str] = Field(None, max_length=254)


class OAuthExchange(BaseModel):
    """The one-time code the shared auth service sends back after Google sign-in."""
    code: str = Field(..., min_length=10, max_length=200)
