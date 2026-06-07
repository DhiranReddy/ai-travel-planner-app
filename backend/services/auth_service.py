"""
Authentication service for JWT token management and password hashing
"""

from datetime import datetime, timedelta
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
import hashlib
from backend.utils.config import config
from backend.utils.logging_config import logger

# Password hashing context - support both bcrypt and pbkdf2_sha256 for backward compatibility
# New passwords use pbkdf2_sha256, but we can verify old bcrypt hashes
pwd_context = CryptContext(schemes=["pbkdf2_sha256", "bcrypt"], deprecated="auto")

# JWT settings from config
SECRET_KEY = config.JWT_SECRET_KEY
ALGORITHM = config.JWT_ALGORITHM
ACCESS_TOKEN_EXPIRE_MINUTES = config.JWT_ACCESS_TOKEN_EXPIRE_MINUTES


def _normalize_password(password: str) -> str:
    """
    Normalize password using SHA256 to ensure it's always under bcrypt's 72 byte limit.
    This prevents bcrypt ValueError on Windows.
    
    Args:
        password: Plain text password
    
    Returns:
        SHA256 hash of password (always 64 hex chars = 64 bytes)
    """
    # Always use SHA256 to ensure we never exceed 72 bytes
    # This works around Windows bcrypt library issues
    return hashlib.sha256(password.encode('utf-8')).hexdigest()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verify a plain password against a hashed password.
    
    Args:
        plain_password: Plain text password
        hashed_password: Hashed password from database
    
    Returns:
        True if password matches, False otherwise
    """
    normalized_password = _normalize_password(plain_password)
    return pwd_context.verify(normalized_password, hashed_password)


def get_password_hash(password: str) -> str:
    """
    Hash a password using bcrypt.
    
    Args:
        password: Plain text password
    
    Returns:
        Hashed password
    """
    normalized_password = _normalize_password(password)
    return pwd_context.hash(normalized_password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """
    Create a JWT access token.
    
    Args:
        data: Data to encode in the token (usually user_id and email)
        expires_delta: Optional custom expiration time
    
    Returns:
        Encoded JWT token
    """
    to_encode = data.copy()
    
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    
    to_encode.update({"exp": expire, "iat": datetime.utcnow()})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    
    return encoded_jwt


def decode_access_token(token: str) -> Optional[dict]:
    """
    Decode and verify a JWT access token.
    
    Args:
        token: JWT token to decode
    
    Returns:
        Decoded token data or None if invalid
    """
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError as e:
        logger.warning(f"JWT decode error: {str(e)}")
        return None


def create_reset_token(email: str) -> str:
    """
    Create a password reset token.
    
    Args:
        email: User email address
    
    Returns:
        Encoded reset token (valid for 1 hour)
    """
    expire = datetime.utcnow() + timedelta(hours=1)
    data = {"email": email, "exp": expire, "type": "reset"}
    return jwt.encode(data, SECRET_KEY, algorithm=ALGORITHM)


def verify_reset_token(token: str) -> Optional[str]:
    """
    Verify a password reset token.
    
    Args:
        token: Reset token to verify
    
    Returns:
        Email address if token is valid, None otherwise
    """
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("type") != "reset":
            return None
        return payload.get("email")
    except JWTError:
        return None


def create_email_verification_token(email: str) -> str:
    """
    Create an email verification token.

    Args:
        email: User email address

    Returns:
        Encoded verification token (valid for 24 hours)
    """
    expire = datetime.utcnow() + timedelta(hours=24)
    data = {"email": email, "exp": expire, "type": "email_verification"}
    return jwt.encode(data, SECRET_KEY, algorithm=ALGORITHM)


def verify_email_verification_token(token: str) -> Optional[str]:
    """
    Verify an email verification token.

    Args:
        token: Verification token to verify

    Returns:
        Email address if token is valid, None otherwise
    """
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("type") != "email_verification":
            return None
        return payload.get("email")
    except JWTError:
        return None
