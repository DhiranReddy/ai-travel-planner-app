"""
Auth router - handles authentication endpoints (MongoDB/Beanie)
"""

import asyncio
import re
import secrets

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status, Request, Response
from datetime import datetime
from bson import ObjectId

from backend.utils.rate_limiter import limiter, get_rate_limit

from backend.models.user import User
from backend.models.auth_session import AuthSession
from backend.schemas.user import (
    UserCreate, UserLogin, UserResponse, UserUpdate,
    TokenResponse, ChangePassword, PasswordResetRequest, PasswordReset, RefreshRequest,
    AuthSessionResponse, HometownResponse, DeleteAccountRequest, OAuthExchange,
)
from backend.services.hometown import home_currency, resolve_place
from backend.services.auth_service import (
    verify_password, get_password_hash,
    create_reset_token, verify_reset_token, reset_token_matches_password,
    create_email_verification_token, verify_email_verification_token,
    issue_session, set_auth_cookies, clear_auth_cookies, rotate_session, link_participants,
    revoke_refresh_token, revoke_user_sessions, REFRESH_COOKIE,
)
from backend.services.email_service import email_service
from backend.services.auth_hub import AuthHubError, exchange_code
from backend.dependencies.auth import get_current_active_user
from backend.utils.logging_config import logger

router = APIRouter()


def _is_native_request(request: Request) -> bool:
    platform = request.headers.get("x-client-platform", "").lower()
    return platform in {"native", "android", "ios"}


def _native_token(token: str, request: Request) -> str | None:
    """Only explicit native clients receive credentials in response bodies."""
    return token if _is_native_request(request) else None


def _send_signup_verification(email: str, name: str) -> None:
    try:
        token = create_email_verification_token(email)
        if not email_service.send_verification_email(to_email=email, to_name=name, verification_token=token):
            logger.warning(f"[REGISTER] Verification email not sent to {email}")
    except Exception as e:
        logger.error(f"[REGISTER] Verification email failed for {email}: {e!r}")


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit(get_rate_limit("auth"))
async def register(request: Request, response: Response, user_data: UserCreate, background_tasks: BackgroundTasks):
    """
    Register a new user account.
    
    - **email**: Valid email address (must be unique)
    - **password**: Strong password (min 8 chars, 1 upper, 1 lower, 1 digit)
    - **name**: Full name
    """
    logger.info(f"[REGISTER] Registration attempt for email: {user_data.email}")
    try:
        # Check if user already exists
        logger.debug(f"[REGISTER] Checking if user exists: {user_data.email}")
        existing_user = await User.find_one(User.email == user_data.email)
        if existing_user:
            logger.warning(f"[REGISTER] Email already exists: {user_data.email}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered"
            )
        
        hometown = await resolve_place(user_data.hometown)
        if hometown is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="We couldn't find that hometown. Try the city and country, like \"Pune, India\".",
            )

        # Hash password
        logger.debug(f"[REGISTER] Hashing password for: {user_data.email}")
        hashed_password = get_password_hash(user_data.password)
        
        # Create new user
        logger.debug(f"[REGISTER] Creating user document for: {user_data.email}")
        new_user = User(
            email=user_data.email,
            hashed_password=hashed_password,
            name=user_data.name,
            hometown=hometown,
            # Only at sign-up: budgets are stored in the owner's currency, so changing it
            # later would relabel amounts without converting them.
            currency_preference=home_currency(hometown),
            is_active=True,
            is_verified=False,
            last_login=datetime.utcnow(),
        )
        
        logger.debug(f"[REGISTER] Inserting user into database: {user_data.email}")
        await new_user.insert()
        logger.info(f"[REGISTER] [OK] New user registered successfully: {new_user.email} (ID: {new_user.id})")
        # Verification email goes out after the response; a mail failure must not fail sign-up.
        background_tasks.add_task(_send_signup_verification, new_user.email, new_user.name)
        
        # Create access token
        logger.debug(f"[REGISTER] Creating access token for: {new_user.email}")
        access_token, refresh_token, csrf_token = await issue_session(new_user, request)
        if not _is_native_request(request):
            set_auth_cookies(response, access_token, refresh_token, csrf_token)
        
        # Prepare user response
        user_response = _user_response(new_user)
        
        logger.info(f"[REGISTER] [OK] Registration completed for: {new_user.email}")
        return TokenResponse(
            access_token=_native_token(access_token, request),
            refresh_token=_native_token(refresh_token, request),
            token_type="bearer",
            user=user_response
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[REGISTER] [ERROR] Registration error for {user_data.email}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to register user"
        )


@router.post("/login", response_model=TokenResponse)
@limiter.limit(get_rate_limit("auth"))
async def login(request: Request, response: Response, credentials: UserLogin):
    """
    Login with email and password.
    
    - **email**: Registered email address
    - **password**: User password
    
    Returns JWT access token and user information.
    """
    logger.info(f"[LOGIN] Login attempt for email: {credentials.email}")
    try:
        # Find user by email
        logger.debug(f"[LOGIN] Looking up user: {credentials.email}")
        user = await User.find_one(User.email == credentials.email)
        
        if not user:
            logger.warning(f"[LOGIN] [ERROR] User not found: {credentials.email}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        logger.debug(f"[LOGIN] Verifying password for: {credentials.email}")
        if not verify_password(credentials.password, user.hashed_password):
            logger.warning(f"[LOGIN] [ERROR] Invalid password for: {credentials.email}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Check if user is active
        logger.debug(f"[LOGIN] Checking if user is active: {credentials.email}")
        if not user.is_active:
            logger.warning(f"[LOGIN] [ERROR] Inactive account: {credentials.email}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is inactive. Please contact support."
            )
        
        # Update last login
        logger.debug(f"[LOGIN] Updating last login timestamp for: {user.email}")
        user.last_login = datetime.utcnow()
        await user.save()
        
        logger.info(f"[LOGIN] [OK] User logged in successfully: {user.email} (ID: {user.id})")
        
        # Create access token
        logger.debug(f"[LOGIN] Creating access token for: {user.email}")
        access_token, refresh_token, csrf_token = await issue_session(user, request)
        if not _is_native_request(request):
            set_auth_cookies(response, access_token, refresh_token, csrf_token)
        
        # Prepare user response
        user_response = _user_response(user)
        
        logger.info(f"[LOGIN] [OK] Login completed for: {user.email}")
        return TokenResponse(
            access_token=_native_token(access_token, request),
            refresh_token=_native_token(refresh_token, request),
            token_type="bearer",
            user=user_response
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[LOGIN] [ERROR] Login error for {credentials.email}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Login failed"
        )


def _unusable_password() -> str:
    """A hash nobody knows the password for: the account signs in with Google until one is set."""
    return get_password_hash(secrets.token_urlsafe(32))


async def user_for_google_identity(identity: dict) -> User:
    """The WandrAI account for a Google identity: linked before, matched by email, or new."""
    user = await User.find_one(User.auth_user_id == identity["sub"])
    if user:
        return user
    user = await User.find_one({"email": {"$regex": f"^{re.escape(identity['email'])}$", "$options": "i"}})
    if user:
        if not user.is_verified:
            # Someone may have signed up with this address and a password they know. Google just
            # proved who owns it, so that password and its sessions go.
            user.hashed_password = _unusable_password()
            user.has_password = False
            await revoke_user_sessions(str(user.id))
        user.auth_user_id = identity["sub"]
        user.is_verified = True
        user.avatar_url = user.avatar_url or identity.get("avatar_url")
        await user.save()
        return user
    user = User(
        email=identity["email"],
        hashed_password=_unusable_password(),
        has_password=False,
        auth_user_id=identity["sub"],
        name=identity["name"] or identity["email"].split("@")[0],
        avatar_url=identity.get("avatar_url"),
        is_active=True,
        is_verified=True,
    )
    await user.insert()
    logger.info(f"[GOOGLE_SIGNIN] New account from Google: {user.email} (ID: {user.id})")
    return user


@router.post("/oauth/exchange", response_model=TokenResponse)
@limiter.limit(get_rate_limit("auth"))
async def google_sign_in(request: Request, response: Response, payload: OAuthExchange):
    """Finish Google sign-in: swap the auth service's one-time code for a WandrAI session."""
    try:
        identity = await exchange_code(payload.code)
    except AuthHubError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    user = await user_for_google_identity(identity)
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is inactive. Please contact support.")
    user.last_login = datetime.utcnow()
    await user.save()
    access_token, refresh_token, csrf_token = await issue_session(user, request)
    if not _is_native_request(request):
        set_auth_cookies(response, access_token, refresh_token, csrf_token)
    return TokenResponse(
        access_token=_native_token(access_token, request),
        refresh_token=_native_token(refresh_token, request),
        token_type="bearer",
        user=_user_response(user),
    )


@router.get("/me", response_model=UserResponse)
async def get_current_user_profile(current_user: User = Depends(get_current_active_user)):
    """
    Get current authenticated user profile.
    
    Requires authentication token.
    """
    logger.info(f"[GET_PROFILE] Profile requested for: {current_user.email}")
    return _user_response(current_user)


@router.put("/me", response_model=UserResponse)
async def update_profile(
    user_update: UserUpdate,
    current_user: User = Depends(get_current_active_user)
):
    """
    Update current user profile.
    
    - **name**: Update full name
    - **phone**: Update phone number
    - **avatar_url**: Update avatar URL
    - **currency_preference**: Update preferred currency (3-letter code)
    """
    logger.info(f"[UPDATE_PROFILE] Profile update request for: {current_user.email}")
    try:
        # Update fields if provided
        if user_update.name is not None:
            logger.debug(f"[UPDATE_PROFILE] Updating name for: {current_user.email}")
            current_user.name = user_update.name
        if user_update.phone is not None:
            logger.debug(f"[UPDATE_PROFILE] Updating phone for: {current_user.email}")
            current_user.phone = user_update.phone
        if user_update.avatar_url is not None:
            logger.debug(f"[UPDATE_PROFILE] Updating avatar for: {current_user.email}")
            current_user.avatar_url = user_update.avatar_url
        if user_update.currency_preference is not None:
            logger.debug(f"[UPDATE_PROFILE] Updating currency preference to {user_update.currency_preference} for: {current_user.email}")
            current_user.currency_preference = user_update.currency_preference
        
        current_user.updated_at = datetime.utcnow()
        logger.debug(f"[UPDATE_PROFILE] Saving profile changes for: {current_user.email}")
        await current_user.save()
        
        logger.info(f"[UPDATE_PROFILE] [OK] Profile updated successfully: {current_user.email}")
        return _user_response(current_user)
    except Exception as e:
        logger.error(f"[UPDATE_PROFILE] [ERROR] Profile update error for {current_user.email}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update profile"
        )


@router.post("/change-password")
async def change_password(
    request: Request,
    response: Response,
    password_data: ChangePassword,
    current_user: User = Depends(get_current_active_user)
):
    """
    Change user password.
    
    - **current_password**: Current password for verification
    - **new_password**: New password (min 8 chars, 1 upper, 1 lower, 1 digit)
    """
    logger.info(f"[CHANGE_PASSWORD] Password change request for: {current_user.email}")
    try:
        if not current_user.has_password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You sign in with Google. Use the emailed link to set a password.",
            )
        # Verify current password
        logger.debug(f"[CHANGE_PASSWORD] Verifying current password for: {current_user.email}")
        if not verify_password(password_data.current_password, current_user.hashed_password):
            logger.warning(f"[CHANGE_PASSWORD] [ERROR] Incorrect current password for: {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Current password is incorrect"
            )
        
        # Check if new password is same as old
        if password_data.current_password == password_data.new_password:
            logger.warning(f"[CHANGE_PASSWORD] [ERROR] New password same as old for: {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="New password must be different from current password"
            )
        
        # Hash and update password
        logger.debug(f"[CHANGE_PASSWORD] Hashing new password for: {current_user.email}")
        current_user.hashed_password = get_password_hash(password_data.new_password)
        current_user.updated_at = datetime.utcnow()
        await current_user.save()
        # Sign out every other device, but keep this one signed in with a fresh session.
        await revoke_user_sessions(str(current_user.id))
        access_token, refresh_token, csrf_token = await issue_session(current_user, request)
        if not _is_native_request(request):
            set_auth_cookies(response, access_token, refresh_token, csrf_token)

        logger.info(f"[CHANGE_PASSWORD] [OK] Password changed successfully: {current_user.email}")
        return {
            "message": "Password changed successfully",
            "access_token": _native_token(access_token, request),
            "refresh_token": _native_token(refresh_token, request),
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[CHANGE_PASSWORD] [ERROR] Password change error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to change password"
        )


@router.post("/forgot-password")
@limiter.limit(get_rate_limit("auth"))
async def forgot_password(request: Request, reset_request: PasswordResetRequest):
    """
    Request password reset token.
    
    - **email**: Email address of the account
    
    Sends a password reset link via email.
    """
    logger.info(f"[FORGOT_PASSWORD] Password reset requested for: {reset_request.email}")
    # Find user
    user = await User.find_one(User.email == reset_request.email)
    
    # Don't reveal if user exists or not (security best practice)
    if not user:
        logger.info(f"[FORGOT_PASSWORD] User not found (not logged for security): {reset_request.email}")
        return {"message": "If the email exists, a reset link has been sent"}
    
    # Create reset token
    logger.debug(f"[FORGOT_PASSWORD] Creating reset token for: {user.email}")
    reset_token = create_reset_token(user.email, user.hashed_password)
    
    # Send password reset email
    try:
        logger.debug(f"[FORGOT_PASSWORD] Sending reset email to: {user.email}")
        await asyncio.to_thread(
            email_service.send_password_reset_email,
            to_email=user.email,
            to_name=user.name,
            reset_token=reset_token
        )
        logger.info(f"[FORGOT_PASSWORD] [OK] Password reset email sent to: {user.email}")
    except Exception as e:
        logger.error(f"[FORGOT_PASSWORD] [ERROR] Error sending reset email to {user.email}: {str(e)}")
        # Don't fail the request if email fails
    
    return {"message": "If the email exists, a reset link has been sent"}


@router.post("/send-verification-email")
async def send_verification_email(current_user: User = Depends(get_current_active_user)):
    """
    Send account verification email to current user.
    """
    if current_user.is_verified:
        return {"message": "Account is already verified"}

    verification_token = create_email_verification_token(current_user.email)

    try:
        sent = await asyncio.to_thread(
            email_service.send_verification_email,
            to_email=current_user.email,
            to_name=current_user.name,
            verification_token=verification_token,
        )
        if not sent:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to send verification email",
            )
    except Exception as e:
        logger.error(f"[SEND_VERIFY_EMAIL] [ERROR] Failed for {current_user.email}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to send verification email",
        )

    return {"message": "Verification email sent"}


@router.post("/verify-email")
async def verify_email(token: str):
    """
    Verify account email using verification token.
    """
    email = verify_email_verification_token(token)
    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification token"
        )

    user = await User.find_one(User.email == email)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    if not user.is_verified:
        user.is_verified = True
        user.updated_at = datetime.utcnow()
        await user.save()
    await link_participants(user)

    return {"message": "Email verified successfully"}


@router.post("/reset-password")
@limiter.limit(get_rate_limit("auth"))
async def reset_password(request: Request, reset_data: PasswordReset):
    """
    Reset password using reset token.
    
    - **token**: Password reset token
    - **new_password**: New password (min 8 chars, 1 upper, 1 lower, 1 digit)
    """
    logger.info(f"[RESET_PASSWORD] Password reset attempt with token")
    try:
        # Verify reset token
        logger.debug(f"[RESET_PASSWORD] Verifying reset token")
        claims = verify_reset_token(reset_data.token)
        email = claims.get("email") if claims else None
        if not email:
            logger.warning(f"[RESET_PASSWORD] [ERROR] Invalid or expired token")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or expired reset token"
            )
        
        # Find user
        logger.debug(f"[RESET_PASSWORD] Looking up user: {email}")
        user = await User.find_one(User.email == email)
        # Unknown user and already-used link get the same answer as a bad token.
        if not user or not reset_token_matches_password(claims, user.hashed_password):
            logger.warning("[RESET_PASSWORD] [ERROR] Reset link already used or user missing")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or expired reset token"
            )
        
        # Hash and update password
        logger.debug(f"[RESET_PASSWORD] Hashing new password for: {user.email}")
        user.hashed_password = get_password_hash(reset_data.new_password)
        user.has_password = True
        user.updated_at = datetime.utcnow()
        await user.save()
        await revoke_user_sessions(str(user.id))
        
        logger.info(f"[RESET_PASSWORD] [OK] Password reset successful for: {user.email}")
        return {"message": "Password reset successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[RESET_PASSWORD] [ERROR] Password reset error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to reset password"
        )



def _hometown_response(user: User) -> HometownResponse | None:
    home = user.hometown
    if not home:
        return None
    return HometownResponse(
        label=home.label, city=home.city, country=home.country, verified=home.verified,
        verified_via=home.verified_via,
        verified_at=home.verified_at.isoformat() if home.verified_at else None,
    )


def _user_response(user: User) -> UserResponse:
    return UserResponse(
        id=str(user.id), email=user.email, name=user.name, phone=user.phone,
        avatar_url=user.avatar_url, currency_preference=user.currency_preference,
        is_active=user.is_active, is_verified=user.is_verified,
        created_at=user.created_at.isoformat(),
        last_login=user.last_login.isoformat() if user.last_login else None,
        hometown=_hometown_response(user),
        has_password=user.has_password,
    )


@router.post("/refresh", response_model=TokenResponse)
@limiter.limit(get_rate_limit("refresh"))
async def refresh(request: Request, response: Response, refresh_data: RefreshRequest | None = None):
    raw_token = (refresh_data.refresh_token if refresh_data else None) or request.cookies.get(REFRESH_COOKIE)
    if not raw_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token required")
    rotated = await rotate_session(raw_token, request)
    if not rotated:
        clear_auth_cookies(response)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token")
    user, access_token, refresh_token, csrf_token = rotated
    if not _is_native_request(request):
        set_auth_cookies(response, access_token, refresh_token, csrf_token)
    return TokenResponse(
        access_token=_native_token(access_token, request),
        refresh_token=_native_token(refresh_token, request),
        token_type="bearer",
        user=_user_response(user),
    )


@router.post("/delete-account")
@limiter.limit(get_rate_limit("auth"))
async def delete_my_account(
    request: Request,
    response: Response,
    payload: DeleteAccountRequest,
    current_user: User = Depends(get_current_active_user),
):
    """Permanently delete the signed-in account and its data (see services/account_deletion)."""
    from backend.services.account_deletion import delete_account

    if current_user.has_password:
        if not payload.password or not verify_password(payload.password, current_user.hashed_password):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="That password isn't right.")
    elif (payload.confirm_email or "").strip().lower() != current_user.email.lower():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Type your email address exactly as shown.")
    counts = await delete_account(current_user)
    clear_auth_cookies(response)
    return {"message": "Your account and its data have been deleted.", **counts}


@router.post("/logout")
async def logout(request: Request, response: Response, logout_data: RefreshRequest | None = None):
    """
    Logout current user.
    
    Revokes the current refresh session and clears browser credentials.
    """
    raw_token = (logout_data.refresh_token if logout_data else None) or request.cookies.get(REFRESH_COOKIE)
    await revoke_refresh_token(raw_token)
    clear_auth_cookies(response)
    return {"message": "Logout successful"}


@router.get("/sessions", response_model=list[AuthSessionResponse])
async def list_sessions(request: Request, current_user: User = Depends(get_current_active_user)):
    from backend.services.auth_service import hash_refresh_token

    raw_refresh = request.cookies.get(REFRESH_COOKIE)
    current_hash = hash_refresh_token(raw_refresh) if raw_refresh else None
    sessions = await AuthSession.find(
        AuthSession.user_id == str(current_user.id),
        AuthSession.revoked_at == None,  # noqa: E711
    ).sort(-AuthSession.created_at).to_list()
    return [
        AuthSessionResponse(
            id=str(session.id),
            created_at=(session.signed_in_at or session.created_at).isoformat(),
            expires_at=session.expires_at.isoformat(),
            user_agent=session.user_agent,
            ip_address=session.ip_address,
            current=session.token_hash == current_hash,
        )
        for session in sessions
    ]


@router.delete("/sessions", status_code=status.HTTP_200_OK)
async def revoke_other_sessions(keep: str, current_user: User = Depends(get_current_active_user)):
    """Sign out every device except the one named in `keep` (this device)."""
    try:
        kept = ObjectId(keep)
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown device")
    result = await AuthSession.get_motor_collection().update_many(
        {"user_id": str(current_user.id), "revoked_at": None, "_id": {"$ne": kept}},
        {"$set": {"revoked_at": datetime.utcnow()}},
    )
    return {"signed_out": result.modified_count}


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_session(session_id: str, current_user: User = Depends(get_current_active_user)):
    try:
        session = await AuthSession.get(ObjectId(session_id))
    except Exception:
        session = None
    if not session or session.user_id != str(current_user.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    if not session.revoked_at:
        session.revoked_at = datetime.utcnow()
        await session.save()
