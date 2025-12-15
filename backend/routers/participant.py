"""
Participant router - handles all participant-related endpoints
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from uuid import UUID

from database import get_db
from models.participant import Participant
from schemas.participant import CreateParticipantRequest, ParticipantResponse

router = APIRouter()


@router.post("", response_model=ParticipantResponse, status_code=status.HTTP_201_CREATED)
async def create_participant(
    participant_data: CreateParticipantRequest,
    db: Session = Depends(get_db)
):
    """Create a new participant"""
    participant = Participant(**participant_data.model_dump())
    db.add(participant)
    db.commit()
    db.refresh(participant)
    return participant


@router.get("/trip/{trip_id}", response_model=List[ParticipantResponse])
async def get_trip_participants(trip_id: UUID, db: Session = Depends(get_db)):
    """Get all participants for a trip"""
    participants = db.query(Participant).filter(Participant.trip_id == trip_id).all()
    return participants


@router.get("/{participant_id}", response_model=ParticipantResponse)
async def get_participant(participant_id: UUID, db: Session = Depends(get_db)):
    """Get a participant by ID"""
    participant = db.query(Participant).filter(Participant.id == participant_id).first()
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Participant with ID {participant_id} not found"
        )
    return participant


@router.delete("/{participant_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_participant(participant_id: UUID, db: Session = Depends(get_db)):
    """Delete a participant"""
    participant = db.query(Participant).filter(Participant.id == participant_id).first()
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Participant with ID {participant_id} not found"
        )
    
    db.delete(participant)
    db.commit()
    return None
