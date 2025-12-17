"""
Invitation router - handles all invitation-related endpoints
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from uuid import UUID
from datetime import datetime, timedelta
import secrets

from database import get_db
from models.invitation import Invitation, InvitationStatus
from models.trip import Trip
from models.participant import Participant
from models.user import User
from schemas.invitation import (
    SendInvitationRequest,
    InvitationResponse,
    AcceptInvitationRequest,
    InvitationWithTripDetails
)
from services.email_service import email_service
from dependencies.auth import get_current_user, get_optional_user

router = APIRouter()


@router.post("", response_model=InvitationResponse, status_code=status.HTTP_201_CREATED)
async def send_invitation(
    invitation_data: SendInvitationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Send a trip invitation via email.
    
    - **trip_id**: ID of the trip
    - **email**: Email address of the invitee
    - **name**: Name of the invitee
    - **message**: Optional personal message
    """
    # Verify trip exists and user has permission
    trip = db.query(Trip).filter(Trip.id == invitation_data.trip_id).first()
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )
    
    # Check if already invited
    existing_invitation = db.query(Invitation).filter(
        Invitation.trip_id == invitation_data.trip_id,
        Invitation.email == invitation_data.email,
        Invitation.status == InvitationStatus.PENDING
    ).first()
    
    if existing_invitation:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User already has a pending invitation for this trip"
        )
    
    # Check if already a participant
    existing_participant = db.query(Participant).filter(
        Participant.trip_id == invitation_data.trip_id,
        Participant.email == invitation_data.email
    ).first()
    
    if existing_participant:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User is already a participant in this trip"
        )
    
    # Generate unique token
    token = secrets.token_urlsafe(32)
    
    # Create invitation
    expires_at = datetime.utcnow() + timedelta(days=7)  # 7 days to accept
    
    invitation = Invitation(
        trip_id=invitation_data.trip_id,
        invited_by=current_user.id,
        email=invitation_data.email,
        name=invitation_data.name,
        token=token,
        message=invitation_data.message,
        status=InvitationStatus.PENDING,
        expires_at=expires_at.isoformat()
    )
    
    db.add(invitation)
    db.commit()
    db.refresh(invitation)
    
    # Send invitation email
    try:
        email_service.send_invitation_email(
            to_email=invitation_data.email,
            to_name=invitation_data.name,
            trip_name=trip.name,
            inviter_name=current_user.name,
            invitation_token=token
        )
    except Exception as e:
        print(f"Error sending invitation email: {str(e)}")
        # Don't fail the request if email fails
    
    return invitation


@router.get("/{token}", response_model=InvitationWithTripDetails)
async def get_invitation(
    token: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_optional_user)
):
    """
    Get invitation details by token (public endpoint).
    
    - **token**: Invitation token
    """
    invitation = db.query(Invitation).filter(Invitation.token == token).first()
    
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found"
        )
    
    # Check if expired
    if invitation.is_expired():
        invitation.status = InvitationStatus.EXPIRED
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Invitation has expired"
        )
    
    # Get trip details
    trip = invitation.trip
    inviter = db.query(User).filter(User.id == invitation.invited_by).first()
    
    return InvitationWithTripDetails(
        invitation=InvitationResponse.from_orm(invitation),
        trip_name=trip.name,
        trip_start_date=str(trip.start_date),
        trip_end_date=str(trip.end_date),
        trip_destinations=trip.destinations,
        invited_by_name=inviter.name if inviter else "Unknown"
    )


@router.post("/{token}/accept", status_code=status.HTTP_200_OK)
async def accept_invitation(
    token: str,
    accept_data: AcceptInvitationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_optional_user)
):
    """
    Accept a trip invitation.
    
    - **token**: Invitation token
    - **user_id**: Optional user ID if already registered
    """
    invitation = db.query(Invitation).filter(Invitation.token == token).first()
    
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found"
        )
    
    # Check status
    if invitation.status != InvitationStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invitation has already been {invitation.status}"
        )
    
    # Check if expired
    if invitation.is_expired():
        invitation.status = InvitationStatus.EXPIRED
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Invitation has expired"
        )
    
    # Create participant
    participant = Participant(
        trip_id=invitation.trip_id,
        name=invitation.name,
        email=invitation.email,
        status="accepted"
    )
    
    db.add(participant)
    
    # Update invitation
    invitation.status = InvitationStatus.ACCEPTED
    invitation.accepted_at = datetime.utcnow().isoformat()
    invitation.participant_id = participant.id
    
    db.commit()
    db.refresh(participant)
    
    return {
        "message": "Invitation accepted successfully",
        "participant_id": participant.id,
        "trip_id": invitation.trip_id
    }


@router.post("/{token}/decline", status_code=status.HTTP_200_OK)
async def decline_invitation(
    token: str,
    db: Session = Depends(get_db)
):
    """
    Decline a trip invitation.
    
    - **token**: Invitation token
    """
    invitation = db.query(Invitation).filter(Invitation.token == token).first()
    
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invitation not found"
        )
    
    # Check status
    if invitation.status != InvitationStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invitation has already been {invitation.status}"
        )
    
    # Update invitation
    invitation.status = InvitationStatus.DECLINED
    db.commit()
    
    return {"message": "Invitation declined"}


@router.post("/resend/{participant_id}", status_code=status.HTTP_200_OK)
async def resend_invitation(
    participant_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Resend invitation to a participant.
    
    - **participant_id**: ID of the participant
    """
    participant = db.query(Participant).filter(Participant.id == participant_id).first()
    
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Participant not found"
        )
    
    # Get pending invitation
    invitation = db.query(Invitation).filter(
        Invitation.participant_id == participant_id,
        Invitation.status == InvitationStatus.PENDING
    ).first()
    
    if not invitation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No pending invitation found for this participant"
        )
    
    # Get trip
    trip = db.query(Trip).filter(Trip.id == participant.trip_id).first()
    
    # Resend email
    try:
        email_service.send_invitation_email(
            to_email=participant.email,
            to_name=participant.name,
            trip_name=trip.name,
            inviter_name=current_user.name,
            invitation_token=invitation.token
        )
        return {"message": "Invitation resent successfully"}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error resending invitation: {str(e)}"
        )


@router.get("/trip/{trip_id}", response_model=List[InvitationResponse])
async def get_trip_invitations(
    trip_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get all invitations for a trip.
    
    - **trip_id**: ID of the trip
    """
    # Verify trip exists
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )
    
    invitations = db.query(Invitation).filter(Invitation.trip_id == trip_id).all()
    return invitations
