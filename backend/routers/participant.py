"""
Participant router - handles all participant-related endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from datetime import datetime
from bson import ObjectId
from bson.errors import InvalidId

from backend.models.participant import Participant
from backend.models.trip import Trip
from backend.models.user import User
from backend.models.invitation import Invitation, InvitationStatus
from backend.schemas.participant import CreateParticipantRequest, ParticipantResponse
from backend.dependencies.auth import get_current_user
from backend.utils.logging_config import logger

router = APIRouter()


async def _can_access_trip(trip: Trip, current_user: User) -> bool:
    """Return True if the user is the trip owner or an accepted participant."""
    if trip.owner_id == str(current_user.id):
        return True
    participant = await Participant.find_one(
        {"trip_id": str(trip.id),
         "user_id": str(current_user.id),
         "status": "accepted"}
    )
    return participant is not None


@router.post("", response_model=ParticipantResponse, status_code=status.HTTP_201_CREATED)
async def create_participant(
    participant_data: CreateParticipantRequest,
    current_user: User = Depends(get_current_user)
):
    """Create a new participant (requires authentication and trip ownership)"""
    logger.info(f"[CREATE_PARTICIPANT] Adding participant {participant_data.email} to trip {participant_data.trip_id} by {current_user.email}")
    try:
        # Verify trip exists and user owns it
        logger.debug(f"[CREATE_PARTICIPANT] Verifying trip {participant_data.trip_id}")
        try:
            trip = await Trip.get(ObjectId(participant_data.trip_id))
        except InvalidId:
            logger.warning(f"[CREATE_PARTICIPANT] X Invalid trip ID format: {participant_data.trip_id}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid trip ID format"
            )
        
        if not trip:
            logger.warning(f"[CREATE_PARTICIPANT] X Trip not found: {participant_data.trip_id}")
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Trip not found"
            )
        
        if trip.owner_id != str(current_user.id):
            logger.warning(f"[CREATE_PARTICIPANT] X Unauthorized attempt to add participant by {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to add participants to this trip"
            )
        
        # Check for duplicate participants
        logger.debug(f"[CREATE_PARTICIPANT] Checking for duplicate: {participant_data.email}")
        existing = await Participant.find_one(
            {
                "trip_id": participant_data.trip_id,
                "email": participant_data.email,
            }
        )
        if existing:
            logger.warning(f"[CREATE_PARTICIPANT] X Duplicate participant: {participant_data.email}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Participant with this email already exists for this trip"
            )
        
        participant = Participant(**participant_data.model_dump())
        await participant.insert()
        logger.info(f"[CREATE_PARTICIPANT] OK Participant created: {participant.email} for trip {trip.id}")
        return participant.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[CREATE_PARTICIPANT] X Failed to create participant: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create participant"
        )


@router.get("/trip/{trip_id}", response_model=List[ParticipantResponse])
async def get_trip_participants(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get all participants for a trip (requires authentication)"""
    logger.info(f"[GET_PARTICIPANTS] Fetching participants for trip {trip_id} by {current_user.email}")
    # Verify trip exists and user has access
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
    
    if not await _can_access_trip(trip, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view participants for this trip"
        )
    
    participants = await Participant.find({"trip_id": trip_id}).to_list()
    logger.info(f"[GET_PARTICIPANTS] OK Found {len(participants)} participants for trip {trip_id}")

    result = [p.to_dict() for p in participants]
    displayed_emails = {p.email.lower() for p in participants}

    # Prepend the trip owner as a synthetic participant if they don't already have a record
    if trip.owner_email.lower() not in displayed_emails:
        try:
            owner_user = await User.get(ObjectId(trip.owner_id))
            owner_name = owner_user.name if owner_user else trip.owner_email
        except Exception:
            owner_name = trip.owner_email
        now_iso = datetime.utcnow().isoformat()
        result.insert(0, {
            # The owner has no participant record; their user id is their trip identity
            # (the same id expenses and questionnaires use).
            "id": trip.owner_id,
            "name": owner_name,
            "email": trip.owner_email,
            "trip_id": trip_id,
            "user_id": trip.owner_id,
            "role": "owner",
            "status": "accepted",
            "joined_at": None,
            "created_at": now_iso,
            "updated_at": now_iso,
        })
        displayed_emails.add(trip.owner_email.lower())

    # Include invitation records so invitees are visible before they join.
    invitations = await Invitation.find(
        {
            "trip_id": trip_id,
            "status": {
                "$in": [InvitationStatus.PENDING.value, InvitationStatus.ACCEPTED.value],
            },
        }
    ).to_list()

    for invitation in invitations:
        invite_email = invitation.email.lower()
        if invite_email in displayed_emails:
            continue

        invitation_status = "pending" if invitation.status == InvitationStatus.PENDING else "accepted"
        created_iso = invitation.created_at.isoformat() if invitation.created_at else datetime.utcnow().isoformat()
        updated_iso = (invitation.accepted_at or invitation.created_at or datetime.utcnow()).isoformat()

        result.append({
            "id": f"invitation-{str(invitation.id)}",
            "name": invitation.name,
            "email": invitation.email,
            "trip_id": trip_id,
            "user_id": None,
            "role": "member",
            "status": invitation_status,
            "joined_at": invitation.accepted_at.isoformat() if invitation.accepted_at else None,
            "created_at": created_iso,
            "updated_at": updated_iso,
        })
        displayed_emails.add(invite_email)

    return result


@router.get("/{participant_id}", response_model=ParticipantResponse)
async def get_participant(
    participant_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get a participant by ID (requires authentication)"""
    logger.info(f"[GET_PARTICIPANT] Fetching participant {participant_id} by {current_user.email}")
    try:
        participant = await Participant.get(ObjectId(participant_id))
    except InvalidId:
        logger.warning(f"[GET_PARTICIPANT] X Invalid participant ID format: {participant_id}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid participant ID format"
        )
    
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Participant with ID {participant_id} not found"
        )
    
    # Verify trip access (owner or accepted participant)
    trip = await Trip.get(ObjectId(participant.trip_id))
    if not trip:
        raise HTTPException(status_code=404, detail="Participant trip not found")
    if not await _can_access_trip(trip, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view this participant"
        )
    
    logger.info(f"[GET_PARTICIPANT] OK Participant {participant_id} retrieved")
    return participant.to_dict()


@router.delete("/{participant_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_participant(
    participant_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete a participant (requires authentication and trip ownership)"""
    logger.info(f"[DELETE_PARTICIPANT] Delete request for participant {participant_id} by {current_user.email}")
    if participant_id.startswith("invitation-"):
        # The participant list shows invitees before they join as "invitation-<id>" rows.
        try:
            invitation = await Invitation.get(ObjectId(participant_id.removeprefix("invitation-")))
        except InvalidId:
            raise HTTPException(status_code=400, detail="Invalid participant ID format")
        if not invitation:
            raise HTTPException(status_code=404, detail="Invitation not found")
        trip = await Trip.get(ObjectId(invitation.trip_id))
        if not trip or trip.owner_id != str(current_user.id):
            raise HTTPException(status_code=403, detail="You do not have permission to delete this participant")
        await invitation.delete()
        return None
    try:
        participant = await Participant.get(ObjectId(participant_id))
    except InvalidId:
        logger.warning(f"[DELETE_PARTICIPANT] X Invalid participant ID format: {participant_id}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid participant ID format"
        )
    
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Participant with ID {participant_id} not found"
        )
    
    # Verify trip ownership
    trip = await Trip.get(ObjectId(participant.trip_id))
    if not trip:
        raise HTTPException(status_code=404, detail="Participant trip not found")
    if trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to delete this participant"
        )
    
    logger.debug(f"[DELETE_PARTICIPANT] Deleting participant {participant_id}")
    await participant.delete()
    # Otherwise the accepted invitation brings the member back into the participant list.
    await Invitation.find({"trip_id": participant.trip_id, "email": participant.email}).delete()
    logger.info(f"[DELETE_PARTICIPANT] OK Participant {participant_id} deleted by {current_user.email}")
    logger.info(f"Participant deleted: {participant_id}")
    return None
