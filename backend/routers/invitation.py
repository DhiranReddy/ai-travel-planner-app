"""
Invitation router - handles all invitation-related endpoints (MongoDB/Beanie)
"""

import asyncio

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Optional
from bson import ObjectId
from bson.errors import InvalidId
from datetime import datetime, timedelta
import secrets

from backend.models.invitation import Invitation, InvitationStatus
from backend.models.trip import Trip
from backend.models.participant import Participant, ParticipantRole, ParticipantStatus
from backend.models.user import User
from backend.schemas.invitation import (
    SendInvitationRequest,
    InvitationResponse,
    AcceptInvitationRequest,
    InvitationWithTripDetails
)
from backend.services.email_service import email_service
from backend.dependencies.auth import get_current_user, get_optional_user
from backend.utils.logging_config import logger

router = APIRouter()


async def _can_manage_invitations(trip: Trip, current_user: User) -> bool:
    """Owner or accepted admin can manage trip invitations."""
    if trip.owner_id == str(current_user.id):
        return True

    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "user_id": str(current_user.id),
            "status": "accepted",
            "role": {"$in": [ParticipantRole.ADMIN.value, ParticipantRole.OWNER.value]},
        }
    )
    return participant is not None


@router.post("", response_model=InvitationResponse, status_code=status.HTTP_201_CREATED)
async def send_invitation(
    invitation_data: SendInvitationRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Send a trip invitation via email.
    
    - **trip_id**: ID of the trip
    - **email**: Email address of the invitee
    - **name**: Name of the invitee
    - **message**: Optional personal message
    """
    logger.info(f"[SEND_INVITATION] Invitation to {invitation_data.email} for trip {invitation_data.trip_id} by {current_user.email}")
    try:
        # Verify trip exists and user has permission
        logger.debug(f"[SEND_INVITATION] Verifying trip {invitation_data.trip_id}")
        try:
            trip = await Trip.get(ObjectId(invitation_data.trip_id))
        except InvalidId:
            logger.warning(f"[SEND_INVITATION] X Invalid trip ID format: {invitation_data.trip_id}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid trip ID format"
            )
        
        if not trip:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Trip not found"
            )

        if not await _can_manage_invitations(trip, current_user):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to send invitations for this trip"
            )
        
        if invitation_data.email.lower() == (trip.owner_email or "").lower():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="That's the trip owner. They're already on this trip.")

        # Check if already invited
        existing_invitation = await Invitation.find_one({
            "trip_id": str(invitation_data.trip_id),
            "email": invitation_data.email,
            "status": InvitationStatus.PENDING.value,
        })
        
        if existing_invitation:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This person already has an invitation waiting. Resend it from the list instead."
            )
        
        # Check if already a participant
        existing_participant = await Participant.find_one({
            "trip_id": str(invitation_data.trip_id),
            "email": invitation_data.email,
        })
        
        if existing_participant:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Already on this trip."
            )
        
        # Generate unique token
        token = secrets.token_urlsafe(32)
        
        # Create invitation
        expires_at = datetime.utcnow() + timedelta(days=7)  # 7 days to accept
        
        invitation = Invitation(
            trip_id=str(invitation_data.trip_id),
            invited_by=str(current_user.id),
            email=invitation_data.email,
            name=invitation_data.name,
            token=token,
            message=invitation_data.message,
            status=InvitationStatus.PENDING,
            expires_at=expires_at
        )
        
        await invitation.insert()
        
        # Send invitation email
        try:
            await asyncio.to_thread(
            email_service.send_invitation_email,
                to_email=invitation_data.email,
                to_name=invitation_data.name,
                trip_name=trip.name,
                inviter_name=current_user.name,
                invitation_token=token
            )
        except Exception as e:
            logger.error(f"Error sending invitation email: {str(e)}")
            # Don't fail the request if email fails
        
        return invitation
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error sending invitation: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to send invitation"
        )


@router.get("/{token}", response_model=InvitationWithTripDetails)
async def get_invitation(
    token: str,
    current_user: Optional[User] = Depends(get_optional_user)
):
    """
    Get invitation details by token (public endpoint).
    
    - **token**: Invitation token
    """
    invitation = await Invitation.find_one({"token": token})
    
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found"
        )
    
    # Check if expired
    if invitation.is_expired():
        invitation.status = InvitationStatus.EXPIRED
        await invitation.save()
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Invitation has expired"
        )
    
    # Get trip details
    try:
        trip = await Trip.get(ObjectId(invitation.trip_id))
    except (InvalidId, Exception):
        trip = None
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )
    
    # Get inviter
    try:
        inviter = await User.get(ObjectId(invitation.invited_by))
    except (InvalidId, Exception):
        inviter = None
    
    from backend.schemas.invitation import TripBrief
    from datetime import datetime as _dt

    def _s(val):
        if val is None:
            return None
        if isinstance(val, _dt):
            return val.isoformat()
        return str(val)

    return InvitationWithTripDetails(
        id=_s(invitation.id),
        trip_id=_s(invitation.trip_id),
        email=invitation.email,
        name=invitation.name,
        token=invitation.token,
        status=invitation.status.value,
        message=invitation.message,
        expires_at=_s(invitation.expires_at),
        accepted_at=_s(invitation.accepted_at),
        invited_by_name=inviter.name if inviter else "Unknown",
        trip=TripBrief(
            id=str(trip.id),
            name=trip.name,
            destinations=trip.destinations or [],
            destination=trip.destinations[0] if trip.destinations else None,
            origin=getattr(trip, 'origin', None),
            start_date=_s(trip.start_date),
            end_date=_s(trip.end_date),
            description=getattr(trip, 'description', None),
        )
    )


@router.post("/{token}/accept", status_code=status.HTTP_200_OK)
async def accept_invitation(
    token: str,
    accept_data: Optional[AcceptInvitationRequest] = None,
    current_user: Optional[User] = Depends(get_optional_user)
):
    """
    Accept a trip invitation.
    
    - **token**: Invitation token
    - **user_id**: Optional user ID if already registered
    """
    invitation = await Invitation.find_one({"token": token})
    
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found"
        )
    
    # Check status
    if invitation.status != InvitationStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invitation has already been {invitation.status.value}"
        )
    
    # Check if expired
    if invitation.is_expired():
        invitation.status = InvitationStatus.EXPIRED
        await invitation.save()
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Invitation has expired"
        )

    if current_user and current_user.email.lower() != invitation.email.lower():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sign in with the email address this invitation was sent to",
        )
    
    # Avoid duplicate participant creation when the user has already joined.
    existing_participant = await Participant.find_one({
        "trip_id": invitation.trip_id,
        "email": invitation.email,
    })

    if existing_participant:
        if (
            current_user
            and existing_participant.user_id
            and existing_participant.user_id != str(current_user.id)
        ):
            raise HTTPException(status_code=403, detail="This invitation is already linked to another account")
        if current_user and not existing_participant.user_id:
            existing_participant.user_id = str(current_user.id)
        existing_participant.status = ParticipantStatus.ACCEPTED
        existing_participant.joined_at = existing_participant.joined_at or datetime.utcnow()
        await existing_participant.save()
        invitation.status = InvitationStatus.ACCEPTED
        invitation.accepted_at = datetime.utcnow()
        invitation.participant_id = str(existing_participant.id)
        await invitation.save()

        return {
            "message": "Invitation accepted successfully",
            "participant_id": str(existing_participant.id),
            "trip_id": invitation.trip_id
        }

    # Create participant
    participant = Participant(
        trip_id=invitation.trip_id,
        name=invitation.name,
        email=invitation.email,
        user_id=str(current_user.id) if current_user else None,
        role="member",
        status="accepted",
        joined_at=datetime.utcnow()
    )
    
    await participant.insert()
    
    # Update invitation
    invitation.status = InvitationStatus.ACCEPTED
    invitation.accepted_at = datetime.utcnow()
    invitation.participant_id = str(participant.id)
    
    await invitation.save()
    
    return {
        "message": "Invitation accepted successfully",
        "participant_id": str(participant.id),
        "trip_id": invitation.trip_id
    }


@router.post("/{token}/decline", status_code=status.HTTP_200_OK)
async def decline_invitation(token: str):
    """
    Decline a trip invitation.
    
    - **token**: Invitation token
    """
    invitation = await Invitation.find_one({"token": token})
    
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found"
        )
    
    # Check status
    if invitation.status != InvitationStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invitation has already been {invitation.status.value}"
        )

    if invitation.is_expired():
        invitation.status = InvitationStatus.EXPIRED
        await invitation.save()
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="Invitation has expired")
    
    # Update invitation
    invitation.status = InvitationStatus.DECLINED
    await invitation.save()
    
    return {"message": "Invitation declined"}


@router.post("/resend/{participant_id}", status_code=status.HTTP_200_OK)
async def resend_invitation(
    participant_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Resend invitation to a participant.
    
    - **participant_id**: ID of the participant
    """
    # Accepts the "invitation-<id>" rows from the participant list, or a participant id.
    try:
        if participant_id.startswith("invitation-"):
            invitation = await Invitation.get(ObjectId(participant_id.removeprefix("invitation-")))
        else:
            participant = await Participant.get(ObjectId(participant_id))
            invitation = participant and await Invitation.find_one({
                "trip_id": participant.trip_id, "email": participant.email,
            })
    except InvalidId:
        raise HTTPException(status_code=400, detail="Invalid participant ID format")
    if not invitation or invitation.status != InvitationStatus.PENDING:
        raise HTTPException(status_code=404, detail="No pending invitation found for this participant")

    # Get trip
    try:
        trip = await Trip.get(ObjectId(invitation.trip_id))
    except (InvalidId, Exception):
        trip = None
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )

    if not await _can_manage_invitations(trip, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to resend invitations for this trip"
        )
    
    # Resend email
    try:
        await asyncio.to_thread(
            email_service.send_invitation_email,
            to_email=invitation.email,
            to_name=invitation.name,
            trip_name=trip.name,
            inviter_name=current_user.name,
            invitation_token=invitation.token
        )
        return {"message": "Invitation resent successfully"}
    except Exception as e:
        logger.error(f"Error resending invitation: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error resending invitation"
        )


@router.get("/trip/{trip_id}", response_model=List[InvitationResponse])
async def get_trip_invitations(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Get all invitations for a trip.
    
    - **trip_id**: ID of the trip
    """
    # Verify trip exists
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )

    if not await _can_manage_invitations(trip, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view invitations for this trip"
        )
    
    invitations = await Invitation.find({"trip_id": trip_id}).to_list()
    return invitations
