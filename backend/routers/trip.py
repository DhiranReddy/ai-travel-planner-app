"""
Trip router - handles all trip-related endpoints
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from uuid import UUID

from database import get_db
from models.trip import Trip, TripStatus
from schemas.trip import CreateTripRequest, UpdateTripRequest, TripResponse
import uuid as uuid_lib

router = APIRouter()


@router.post("", response_model=TripResponse, status_code=status.HTTP_201_CREATED)
async def create_trip(trip_data: CreateTripRequest, db: Session = Depends(get_db)):
    """Create a new trip"""
    trip = Trip(
        **trip_data.model_dump(exclude={"constraints"}),
        constraints=trip_data.constraints.model_dump() if trip_data.constraints else None,
        owner_id=str(uuid_lib.uuid4()),  # In production, use authenticated user ID
        status=TripStatus.DRAFT
    )
    db.add(trip)
    db.commit()
    db.refresh(trip)
    return trip


@router.get("", response_model=List[TripResponse])
async def get_all_trips(db: Session = Depends(get_db)):
    """Get all trips"""
    trips = db.query(Trip).all()
    return trips


@router.get("/{trip_id}", response_model=TripResponse)
async def get_trip(trip_id: UUID, db: Session = Depends(get_db)):
    """Get a trip by ID"""
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip with ID {trip_id} not found"
        )
    return trip


@router.put("/{trip_id}", response_model=TripResponse)
async def update_trip(
    trip_id: UUID,
    trip_data: UpdateTripRequest,
    db: Session = Depends(get_db)
):
    """Update a trip"""
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip with ID {trip_id} not found"
        )
    
    update_data = trip_data.model_dump(exclude_unset=True, exclude={"constraints"})
    if trip_data.constraints:
        update_data["constraints"] = trip_data.constraints.model_dump()
    
    for key, value in update_data.items():
        setattr(trip, key, value)
    
    db.commit()
    db.refresh(trip)
    return trip


@router.put("/{trip_id}/status", response_model=TripResponse)
async def update_trip_status(
    trip_id: UUID,
    status: TripStatus,
    db: Session = Depends(get_db)
):
    """Update trip status"""
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip with ID {trip_id} not found"
        )
    
    trip.status = status
    db.commit()
    db.refresh(trip)
    return trip


@router.delete("/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_trip(trip_id: UUID, db: Session = Depends(get_db)):
    """Delete a trip"""
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip with ID {trip_id} not found"
        )
    
    db.delete(trip)
    db.commit()
    return None
