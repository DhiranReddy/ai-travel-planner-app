"""Revocable refresh-token sessions for web and native clients."""

from datetime import datetime
from typing import Optional

from beanie import Document, Indexed
from pydantic import Field
from pymongo import IndexModel


class AuthSession(Document):
    user_id: Indexed(str)
    token_hash: Indexed(str, unique=True)
    expires_at: datetime
    created_at: datetime = Field(default_factory=datetime.utcnow)
    # When the person actually signed in. Refresh rotation makes a new row each time, so
    # created_at moves; this stays put so "Signed in" matches "Last signed in".
    signed_in_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    replaced_by: Optional[str] = None
    user_agent: Optional[str] = None
    ip_address: Optional[str] = None

    class Settings:
        name = "auth_sessions"
        indexes = [IndexModel("expires_at", expireAfterSeconds=0)]

