"""
Trip router - handles all trip-related endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from bson import ObjectId
from bson.errors import InvalidId

from models.trip import Trip, TripStatus
from models.user import User
from schemas.trip import CreateTripRequest, UpdateTripRequest, TripResponse
from dependencies.auth import get_current_user
from utils.logging_config import logger

router = APIRouter()


@router.post("", response_model=TripResponse, status_code=status.HTTP_201_CREATED)
async def create_trip(
    trip_data: CreateTripRequest,
    current_user: User = Depends(get_current_user)
):
    """Create a new trip (requires authentication)"""
    try:
        # Additional validation
        if trip_data.end_date <= trip_data.start_date:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="End date must be after start date"
            )
        
        if not trip_data.destinations or len(trip_data.destinations) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="At least one destination is required"
            )
        
        trip = Trip(
            **trip_data.model_dump(exclude={"constraints"}),
            constraints=trip_data.constraints.model_dump() if trip_data.constraints else None,
            owner_id=str(current_user.id),
            owner_email=current_user.email,
            status=TripStatus.DRAFT
        )
        await trip.insert()
        logger.info(f"Trip created: {trip.id} by user {current_user.email}")
        return trip
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to create trip: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create trip: {str(e)}"
        )


@router.get("", response_model=List[TripResponse])
async def get_all_trips(
    current_user: User = Depends(get_current_user)
):
    """Get all trips for the authenticated user"""
    trips = await Trip.find(Trip.owner_id == str(current_user.id)).to_list()
    return trips


@router.get("/{trip_id}", response_model=TripResponse)
async def get_trip(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get a trip by ID (requires authentication and ownership)"""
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
            detail=f"Trip with ID {trip_id} not found"
        )
    
    # Verify ownership
    if trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this trip"
        )
    
    return trip


@router.put("/{trip_id}", response_model=TripResponse)
async def update_trip(
    trip_id: str,
    trip_data: UpdateTripRequest,
    current_user: User = Depends(get_current_user)
):
    """Update a trip (requires authentication and ownership)"""
    try:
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
                detail=f"Trip with ID {trip_id} not found"
            )
        
        # Verify ownership
        if trip.owner_id != str(current_user.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to update this trip"
            )
        
        update_data = trip_data.model_dump(exclude_unset=True, exclude={"constraints"})
        if trip_data.constraints:
            update_data["constraints"] = trip_data.constraints.model_dump()
        
        # Validate dates if being updated
        if "start_date" in update_data or "end_date" in update_data:
            start = update_data.get("start_date", trip.start_date)
            end = update_data.get("end_date", trip.end_date)
            if end <= start:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="End date must be after start date"
                )
        
        for key, value in update_data.items():
            setattr(trip, key, value)
        
        await trip.save()
        logger.info(f"Trip updated: {trip.id}")
        return trip
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to update trip: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update trip: {str(e)}"
        )


@router.put("/{trip_id}/status", response_model=TripResponse)
async def update_trip_status(
    trip_id: str,
    status: TripStatus,
    current_user: User = Depends(get_current_user)
):
    """Update trip status (requires authentication and ownership)"""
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
            detail=f"Trip with ID {trip_id} not found"
        )
    
    # Verify ownership
    if trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to update this trip"
        )
    
    trip.status = status
    await trip.save()
    logger.info(f"Trip status updated: {trip.id} -> {status}")
    return trip


@router.delete("/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_trip(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete a trip (requires authentication and ownership)"""
    try:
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
                detail=f"Trip with ID {trip_id} not found"
            )
        
        # Verify ownership
        if trip.owner_id != str(current_user.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to delete this trip"
            )
        
        await trip.delete()
        logger.info(f"Trip deleted: {trip_id}")
        return None
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to delete trip: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete trip: {str(e)}"
        )
