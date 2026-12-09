"""
Authentication dependencies and middleware for MongoDB
"""

from fastapi import Depends, HTTPException, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional
from bson import ObjectId
from bson.errors import InvalidId
from datetime import datetime

from backend.models.user import User
from backend.models.auth_session import AuthSession
from backend.services.auth_service import decode_access_token
from backend.utils.logging_config import logger

# Security scheme for JWT Bearer tokens
security = HTTPBearer(auto_error=False)


async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> User:
    """
    Dependency to get the current authenticated user from JWT token.
    
    Args:
        credentials: HTTP Authorization credentials (Bearer token)
    
    Returns:
        Current authenticated user
    
    Raises:
        HTTPException: If token is invalid or user not found
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    
    # Get token from credentials
    token = credentials.credentials if credentials else request.cookies.get("access_token")
    if not token:
        raise credentials_exception
    
    # Decode token
    payload = decode_access_token(token)
    if payload is None:
        raise credentials_exception
    
    # Extract user_id from payload
    user_id: str = payload.get("sub")
    if user_id is None:
        raise credentials_exception

    session_id: Optional[str] = payload.get("sid")
    if session_id:
        try:
            session = await AuthSession.get(ObjectId(session_id))
        except Exception:
            session = None
        if not session or session.user_id != user_id or session.revoked_at or session.expires_at <= datetime.utcnow():
            raise credentials_exception
    
    # Find user in MongoDB
    try:
        user = await User.get(ObjectId(user_id))
        if user is None:
            raise credentials_exception
    except (InvalidId, Exception) as e:
        logger.error(f"Error fetching user: {str(e)}")
        raise credentials_exception
    
    request.state.user = user
    return user


async def get_current_active_user(
    current_user: User = Depends(get_current_user)
) -> User:
    """
    Dependency to get the current active user.
    Ensures the user account is active.
    
    Args:
        current_user: Current authenticated user from get_current_user
    
    Returns:
        Current active user
    
    Raises:
        HTTPException: If user account is inactive
    """
    if not current_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Inactive user account"
        )
    return current_user


async def get_optional_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))
) -> Optional[User]:
    """
    Dependency to optionally get the current user (allows unauthenticated requests).
    
    Args:
        credentials: Optional HTTP Authorization credentials
    
    Returns:
        Current user if authenticated, None otherwise
    """
    token = credentials.credentials if credentials else request.cookies.get("access_token")
    if not token:
        return None
    
    try:
        payload = decode_access_token(token)
        if payload is None:
            return None
        
        user_id: str = payload.get("sub")
        if user_id is None:
            return None

        session_id: Optional[str] = payload.get("sid")
        if session_id:
            session = await AuthSession.get(ObjectId(session_id))
            if not session or session.user_id != user_id or session.revoked_at or session.expires_at <= datetime.utcnow():
                return None
        
        # Get user from MongoDB
        user = await User.get(ObjectId(user_id))
        return user if user and user.is_active else None
    except Exception:
        return None
