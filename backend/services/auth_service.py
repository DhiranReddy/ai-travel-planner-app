"""
Authentication service for JWT token management and password hashing
"""

from datetime import datetime, timedelta
from typing import Optional
import secrets
from jose import JWTError, jwt
from passlib.context import CryptContext
import hashlib
from fastapi import Request, Response
from backend.models.auth_session import AuthSession
from backend.utils.config import config
from backend.utils.logging_config import logger
from backend.utils.rate_limiter import client_ip

# Password hashing context - support both bcrypt and pbkdf2_sha256 for backward compatibility
# New passwords use pbkdf2_sha256, but we can verify old bcrypt hashes
pwd_context = CryptContext(schemes=["pbkdf2_sha256", "bcrypt"], deprecated="auto")

# JWT settings from config
SECRET_KEY = config.JWT_SECRET_KEY
ALGORITHM = config.JWT_ALGORITHM
ACCESS_TOKEN_EXPIRE_MINUTES = config.JWT_ACCESS_TOKEN_EXPIRE_MINUTES
REFRESH_TOKEN_EXPIRE_DAYS = config.JWT_REFRESH_TOKEN_EXPIRE_DAYS
ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"
CSRF_COOKIE = "csrf_token"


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


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


async def link_participants(user) -> None:
    """Attach trip memberships recorded by email to this account once the address is verified.

    Access checks match on user_id only, so an unverified signup can't claim someone else's trips.
    """
    if not getattr(user, "is_verified", False):
        return
    from backend.models.participant import Participant
    await Participant.find({"email": user.email.lower(), "user_id": None}).update({"$set": {"user_id": str(user.id)}})


async def issue_session(user, request: Request, signed_in_at: datetime | None = None) -> tuple[str, str, str]:
    """Create an access token and a server-revocable opaque refresh token.

    signed_in_at carries the original sign-in time across refresh rotations.
    """
    await link_participants(user)
    refresh_token = secrets.token_urlsafe(48)
    csrf_token = secrets.token_urlsafe(32)
    session = AuthSession(
        user_id=str(user.id),
        token_hash=hash_refresh_token(refresh_token),
        expires_at=datetime.utcnow() + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip(request),
        signed_in_at=signed_in_at or datetime.utcnow(),
    )
    await session.insert()
    access_token = create_access_token({
        "sub": str(user.id),
        "email": user.email,
        "sid": str(session.id),
    })
    return access_token, refresh_token, csrf_token


def set_auth_cookies(response: Response, access_token: str, refresh_token: str, csrf_token: str) -> None:
    common = {"secure": config.is_production(), "samesite": "lax", "domain": config.COOKIE_DOMAIN}
    response.set_cookie(ACCESS_COOKIE, access_token, httponly=True, path="/", max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60, **common)
    response.set_cookie(REFRESH_COOKIE, refresh_token, httponly=True, path="/auth", max_age=REFRESH_TOKEN_EXPIRE_DAYS * 86400, **common)
    response.set_cookie(CSRF_COOKIE, csrf_token, httponly=False, path="/", max_age=REFRESH_TOKEN_EXPIRE_DAYS * 86400, **common)


def clear_auth_cookies(response: Response) -> None:
    for name, path in ((ACCESS_COOKIE, "/"), (REFRESH_COOKIE, "/auth"), (CSRF_COOKIE, "/")):
        response.delete_cookie(name, path=path, domain=config.COOKIE_DOMAIN, secure=config.is_production(), samesite="lax")


# Two tabs can refresh with the same token at the same moment; within this window the
# loser gets a fresh session instead of tripping reuse detection.
REFRESH_REUSE_GRACE = timedelta(seconds=30)


async def rotate_session(refresh_token: str, request: Request) -> tuple[object, str, str, str] | None:
    token_hash = hash_refresh_token(refresh_token)
    now = datetime.utcnow()
    # Claim the session atomically so one token can't be rotated twice.
    claimed = await AuthSession.get_motor_collection().find_one_and_update(
        {"token_hash": token_hash, "revoked_at": None, "expires_at": {"$gt": now}},
        {"$set": {"revoked_at": now, "replaced_by": "pending"}},  # marks rotation (vs logout) before the race window
    )
    if claimed:
        user_id = claimed["user_id"]
        signed_in_at = claimed.get("signed_in_at") or claimed.get("created_at")
    else:
        session = await AuthSession.find_one(AuthSession.token_hash == token_hash)
        if not session or not session.revoked_at or not session.replaced_by:
            return None
        if now - session.revoked_at > REFRESH_REUSE_GRACE:
            await revoke_user_sessions(session.user_id)  # a rotated token came back: treat as theft
            return None
        user_id = session.user_id
        signed_in_at = session.signed_in_at or session.created_at
    from backend.models.user import User
    from bson import ObjectId
    user = await User.get(ObjectId(user_id))
    if not user or not user.is_active:
        return None
    access, replacement, csrf = await issue_session(user, request, signed_in_at)
    if claimed:
        await AuthSession.get_motor_collection().update_one(
            {"_id": claimed["_id"]}, {"$set": {"replaced_by": hash_refresh_token(replacement)}}
        )
    return user, access, replacement, csrf


async def revoke_refresh_token(refresh_token: Optional[str]) -> None:
    if not refresh_token:
        return
    session = await AuthSession.find_one(AuthSession.token_hash == hash_refresh_token(refresh_token))
    if session and not session.revoked_at:
        session.revoked_at = datetime.utcnow()
        await session.save()


async def revoke_user_sessions(user_id: str) -> None:
    sessions = await AuthSession.find(
        AuthSession.user_id == user_id,
        AuthSession.revoked_at == None,  # noqa: E711
    ).to_list()
    now = datetime.utcnow()
    for session in sessions:
        session.revoked_at = now
        await session.save()


def _password_fingerprint(password_hash: str) -> str:
    return hashlib.sha256(password_hash.encode()).hexdigest()[:32]


def create_reset_token(email: str, password_hash: str) -> str:
    """
    Create a password reset token, valid for 1 hour.

    The token carries a fingerprint of the current password hash, so it stops
    working as soon as the password changes: each reset link is single-use.
    """
    expire = datetime.utcnow() + timedelta(hours=1)
    data = {"email": email, "exp": expire, "type": "reset", "pwd": _password_fingerprint(password_hash)}
    return jwt.encode(data, SECRET_KEY, algorithm=ALGORITHM)


def verify_reset_token(token: str) -> Optional[dict]:
    """Return the token's claims if it is a valid, unexpired reset token."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        if payload.get("type") != "reset":
            return None
        return payload
    except JWTError:
        return None


def reset_token_matches_password(claims: dict, password_hash: str) -> bool:
    return secrets.compare_digest(str(claims.get("pwd", "")), _password_fingerprint(password_hash))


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
