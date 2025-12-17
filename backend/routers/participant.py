"""
Participant router - handles all participant-related endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from bson import ObjectId
from bson.errors import InvalidId

from models.participant import Participant
from models.trip import Trip
from models.user import User
from schemas.participant import CreateParticipantRequest, ParticipantResponse
from dependencies.auth import get_current_user
from utils.logging_config import logger

router = APIRouter()


@router.post("", response_model=ParticipantResponse, status_code=status.HTTP_201_CREATED)
async def create_participant(
    participant_data: CreateParticipantRequest,
    current_user: User = Depends(get_current_user)
):
    """Create a new participant (requires authentication and trip ownership)"""
    try:
        # Verify trip exists and user owns it
        try:
            trip = await Trip.get(ObjectId(participant_data.trip_id))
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
        
        if trip.owner_id != str(current_user.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to add participants to this trip"
            )
        
        # Check for duplicate participants
        existing = await Participant.find_one(
            Participant.trip_id == participant_data.trip_id,
            Participant.email == participant_data.email
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Participant with this email already exists for this trip"
            )
        
        participant = Participant(**participant_data.model_dump())
        await participant.insert()
        logger.info(f"Participant created: {participant.email} for trip {trip.id}")
        return participant
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to create participant: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create participant: {str(e)}"
        )


@router.get("/trip/{trip_id}", response_model=List[ParticipantResponse])
async def get_trip_participants(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get all participants for a trip (requires authentication)"""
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
    
    if trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view participants for this trip"
        )
    
    participants = await Participant.find(Participant.trip_id == trip_id).to_list()
    return participants


@router.get("/{participant_id}", response_model=ParticipantResponse)
async def get_participant(
    participant_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get a participant by ID (requires authentication)"""
    try:
        participant = await Participant.get(ObjectId(participant_id))
    except InvalidId:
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
    if trip and trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view this participant"
        )
    
    return participant


@router.delete("/{participant_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_participant(
    participant_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete a participant (requires authentication and trip ownership)"""
    try:
        participant = await Participant.get(ObjectId(participant_id))
    except InvalidId:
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
    if trip and trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to delete this participant"
        )
    
    await participant.delete()
    logger.info(f"Participant deleted: {participant_id}")
    return None
