"""
Auth router - handles authentication endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from datetime import datetime
from bson import ObjectId

from models.user import User
from schemas.user import (
    UserCreate, UserLogin, UserResponse, UserUpdate,
    TokenResponse, ChangePassword, PasswordResetRequest, PasswordReset
)
from services.auth_service import (
    verify_password, get_password_hash, create_access_token,
    create_reset_token, verify_reset_token
)
from services.email_service import email_service
from dependencies.auth import get_current_user, get_current_active_user
from utils.logging_config import logger

router = APIRouter()


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(user_data: UserCreate):
    """
    Register a new user account.
    
    - **email**: Valid email address (must be unique)
    - **password**: Strong password (min 8 chars, 1 upper, 1 lower, 1 digit)
    - **name**: Full name
    """
    try:
        # Check if user already exists
        existing_user = await User.find_one(User.email == user_data.email)
        if existing_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered"
            )
        
        # Hash password
        hashed_password = get_password_hash(user_data.password)
        
        # Create new user
        new_user = User(
            email=user_data.email,
            hashed_password=hashed_password,
            name=user_data.name,
            is_active=True,
            is_verified=False
        )
        
        await new_user.insert()
        logger.info(f"New user registered: {new_user.email}")
        
        # Create access token
        access_token = create_access_token(data={"sub": str(new_user.id), "email": new_user.email})
        
        return TokenResponse(
            access_token=access_token,
            token_type="bearer",
            user=UserResponse(**new_user.dict())
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Registration error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to register user"
        )


@router.post("/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    """
    Login with email and password.
    
    - **email**: Registered email address
    - **password**: User password
    
    Returns JWT access token and user information.
    """
    try:
        # Find user by email
        user = await User.find_one(User.email == credentials.email)
        
        if not user or not verify_password(credentials.password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Incorrect email or password",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        # Check if user is active
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is inactive. Please contact support."
            )
        
        # Update last login
        user.last_login = datetime.utcnow()
        await user.save()
        
        logger.info(f"User logged in: {user.email}")
        
        # Create access token
        access_token = create_access_token(data={"sub": str(user.id), "email": user.email})
        
        return TokenResponse(
            access_token=access_token,
            token_type="bearer",
            user=UserResponse(**user.dict())
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Login error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Login failed"
        )


@router.get("/me", response_model=UserResponse)
async def get_current_user_profile(current_user: User = Depends(get_current_active_user)):
    """
    Get current authenticated user profile.
    
    Requires authentication token.
    """
    return UserResponse(**current_user.dict())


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
    """
    try:
        # Update fields if provided
        if user_update.name is not None:
            current_user.name = user_update.name
        if user_update.phone is not None:
            current_user.phone = user_update.phone
        if user_update.avatar_url is not None:
            current_user.avatar_url = user_update.avatar_url
        
        current_user.updated_at = datetime.utcnow()
        await current_user.save()
        
        logger.info(f"User profile updated: {current_user.email}")
        return UserResponse(**current_user.dict())
    except Exception as e:
        logger.error(f"Profile update error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update profile: {str(e)}"
        )


@router.post("/change-password")
async def change_password(
    password_data: ChangePassword,
    current_user: User = Depends(get_current_active_user)
):
    """
    Change user password.
    
    - **current_password**: Current password for verification
    - **new_password**: New password (min 8 chars, 1 upper, 1 lower, 1 digit)
    """
    try:
        # Verify current password
        if not verify_password(password_data.current_password, current_user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Current password is incorrect"
            )
        
        # Check if new password is same as old
        if password_data.current_password == password_data.new_password:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="New password must be different from current password"
            )
        
        # Hash and update password
        current_user.hashed_password = get_password_hash(password_data.new_password)
        current_user.updated_at = datetime.utcnow()
        await current_user.save()
        
        logger.info(f"Password changed for user: {current_user.email}")
        return {"message": "Password changed successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Password change error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to change password"
        )


@router.post("/forgot-password")
async def forgot_password(request: PasswordResetRequest):
    """
    Request password reset token.
    
    - **email**: Email address of the account
    
    Sends a password reset link via email.
    """
    # Find user
    user = await User.find_one(User.email == request.email)
    
    # Don't reveal if user exists or not (security best practice)
    if not user:
        return {"message": "If the email exists, a reset link has been sent"}
    
    # Create reset token
    reset_token = create_reset_token(user.email)
    
    # Send password reset email
    try:
        email_service.send_password_reset_email(
            to_email=user.email,
            to_name=user.name,
            reset_token=reset_token
        )
        logger.info(f"Password reset email sent to: {user.email}")
    except Exception as e:
        logger.error(f"Error sending password reset email: {str(e)}")
        # Don't fail the request if email fails
    
    return {"message": "If the email exists, a reset link has been sent"}


@router.post("/reset-password")
async def reset_password(reset_data: PasswordReset):
    """
    Reset password using reset token.
    
    - **token**: Password reset token
    - **new_password**: New password (min 8 chars, 1 upper, 1 lower, 1 digit)
    """
    try:
        # Verify reset token
        email = verify_reset_token(reset_data.token)
        if not email:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or expired reset token"
            )
        
        # Find user
        user = await User.find_one(User.email == email)
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found"
            )
        
        # Hash and update password
        user.hashed_password = get_password_hash(reset_data.new_password)
        user.updated_at = datetime.utcnow()
        await user.save()
        
        logger.info(f"Password reset successful for: {user.email}")
        return {"message": "Password reset successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Password reset error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to reset password: {str(e)}\"\n        )"



@router.post("/logout")
async def logout(current_user: User = Depends(get_current_active_user)):
    """
    Logout current user.
    
    Note: With JWT, logout is handled client-side by removing the token.
    This endpoint is provided for consistency and can be extended for token blacklisting.
    """
    return {"message": "Logout successful"}
