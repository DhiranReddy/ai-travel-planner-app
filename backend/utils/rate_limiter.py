"""
Rate limiting middleware for API security
"""

from slowapi import Limiter
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from fastapi import Request
import os

def client_ip(request: Request) -> str:
    """The caller's IP for rate limiting.

    Render appends to X-Forwarded-For without clearing it, so its leftmost value is whatever the
    client sent. Render is fronted by Cloudflare, which always overwrites CF-Connecting-IP.
    """
    return request.headers.get("cf-connecting-ip") or get_remote_address(request)


# Initialize rate limiter
limiter = Limiter(
    key_func=client_ip,
    default_limits=[os.getenv("RATE_LIMIT_DEFAULT", "100/minute")],
    storage_uri=os.getenv("RATE_LIMIT_STORAGE", "memory://"),
    strategy="fixed-window"
)

# Rate limit configurations for different endpoint types
RATE_LIMITS = {
    "auth": "5/minute",      # Login/Register/password reset
    "refresh": "30/minute",  # Session refresh: called automatically, must not share the login bucket
    "api": "60/minute",      # General API calls
    "ai": "10/minute",       # AI generation (expensive)
    "upload": "20/minute",   # File uploads
}


def get_rate_limit(limit_type: str = "api") -> str:
    """Get rate limit string for a specific endpoint type"""
    return RATE_LIMITS.get(limit_type, RATE_LIMITS["api"])


def get_user_identifier(request: Request) -> str:
    """
    Get unique identifier for rate limiting
    Tries to use authenticated user ID, falls back to IP address
    """
    # Try to get user ID from request state (set by auth middleware)
    user = getattr(request.state, "user", None)
    if user and hasattr(user, "id"):
        return f"user:{user.id}"
    
    # Fall back to IP address
    return client_ip(request)


# Export for use in main.py
__all__ = ["limiter", "client_ip", "get_rate_limit", "get_user_identifier", "RateLimitExceeded"]
