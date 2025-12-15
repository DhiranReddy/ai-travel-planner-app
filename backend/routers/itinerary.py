"""
Itinerary router - handles all itinerary-related endpoints
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from uuid import UUID

from database import get_db
from models.itinerary import Itinerary
from schemas.itinerary import ItineraryResponse

router = APIRouter()


@router.get("/trip/{trip_id}", response_model=List[ItineraryResponse])
async def get_trip_itineraries(trip_id: UUID, db: Session = Depends(get_db)):
    """Get all itineraries for a trip"""
    itineraries = db.query(Itinerary).filter(Itinerary.trip_id == trip_id).all()
    return itineraries


@router.get("/{itinerary_id}", response_model=ItineraryResponse)
async def get_itinerary(itinerary_id: UUID, db: Session = Depends(get_db)):
    """Get an itinerary by ID"""
    itinerary = db.query(Itinerary).filter(Itinerary.id == itinerary_id).first()
    if not itinerary:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Itinerary with ID {itinerary_id} not found"
        )
    return itinerary


@router.post("/generate/{trip_id}", status_code=status.HTTP_202_ACCEPTED)
async def generate_itinerary(trip_id: UUID, db: Session = Depends(get_db)):
    """Generate a new itinerary for a trip"""
    # TODO: Implement AI model integration
    return {
        "message": "Itinerary generation started",
        "trip_id": trip_id,
        "status": "processing"
    }


@router.delete("/{itinerary_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_itinerary(itinerary_id: UUID, db: Session = Depends(get_db)):
    """Delete an itinerary"""
    itinerary = db.query(Itinerary).filter(Itinerary.id == itinerary_id).first()
    if not itinerary:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Itinerary with ID {itinerary_id} not found"
        )
    
    db.delete(itinerary)
    db.commit()
    return None
