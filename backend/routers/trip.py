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
    logger.info(f"[CREATE_TRIP] Trip creation request from user: {current_user.email}")
    try:
        # Additional validation
        logger.debug(f"[CREATE_TRIP] Validating trip dates: {trip_data.start_date} to {trip_data.end_date}")
        if trip_data.end_date <= trip_data.start_date:
            logger.warning(f"[CREATE_TRIP] ✗ Invalid dates for user {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="End date must be after start date"
            )
        
        logger.debug(f"[CREATE_TRIP] Validating destinations: {len(trip_data.destinations) if trip_data.destinations else 0}")
        if not trip_data.destinations or len(trip_data.destinations) == 0:
            logger.warning(f"[CREATE_TRIP] ✗ No destinations provided by user {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="At least one destination is required"
            )
        
        logger.debug(f"[CREATE_TRIP] Creating trip document for user: {current_user.email}")
        trip = Trip(
            **trip_data.model_dump(exclude={"constraints"}),
            constraints=trip_data.constraints.model_dump() if trip_data.constraints else None,
            owner_id=str(current_user.id),
            owner_email=current_user.email,
            status=TripStatus.DRAFT
        )
        await trip.insert()
        logger.info(f"[CREATE_TRIP] ✓ Trip created successfully: {trip.id} by {current_user.email} | Destinations: {', '.join(trip_data.destinations)}")
        return trip
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[CREATE_TRIP] ✗ Failed to create trip for {current_user.email}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create trip: {str(e)}"
        )


@router.get("", response_model=List[TripResponse])
async def get_all_trips(
    current_user: User = Depends(get_current_user)
):
    """Get all trips for the authenticated user"""
    logger.info(f"[GET_TRIPS] Fetching all trips for user: {current_user.email}")
    trips = await Trip.find(Trip.owner_id == str(current_user.id)).to_list()
    logger.info(f"[GET_TRIPS] ✓ Found {len(trips)} trips for user: {current_user.email}")
    return trips


@router.get("/{trip_id}", response_model=TripResponse)
async def get_trip(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get a trip by ID (requires authentication and ownership)"""
    logger.info(f"[GET_TRIP] Fetching trip {trip_id} for user: {current_user.email}")
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId:
        logger.warning(f"[GET_TRIP] ✗ Invalid trip ID format: {trip_id}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    
    if not trip:
        logger.warning(f"[GET_TRIP] ✗ Trip not found: {trip_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip with ID {trip_id} not found"
        )
    
    # Verify ownership
    logger.debug(f"[GET_TRIP] Verifying ownership for trip {trip_id}")
    if trip.owner_id != str(current_user.id):
        logger.warning(f"[GET_TRIP] ✗ Unauthorized access attempt to trip {trip_id} by {current_user.email}")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this trip"
        )
    
    logger.info(f"[GET_TRIP] ✓ Trip {trip_id} retrieved for user: {current_user.email}")
    return trip


@router.put("/{trip_id}", response_model=TripResponse)
async def update_trip(
    trip_id: str,
    trip_data: UpdateTripRequest,
    current_user: User = Depends(get_current_user)
):
    """Update a trip (requires authentication and ownership)"""
    logger.info(f"[UPDATE_TRIP] Update request for trip {trip_id} from user: {current_user.email}")
    try:
        logger.debug(f"[UPDATE_TRIP] Looking up trip: {trip_id}")
        try:
            trip = await Trip.get(ObjectId(trip_id))
        except InvalidId:
            logger.warning(f"[UPDATE_TRIP] ✗ Invalid trip ID format: {trip_id}")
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
            logger.debug(f"[UPDATE_TRIP] Validating updated dates for trip {trip_id}")
            start = update_data.get("start_date", trip.start_date)
            end = update_data.get("end_date", trip.end_date)
            if end <= start:
                logger.warning(f"[UPDATE_TRIP] ✗ Invalid dates for trip {trip_id}")
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="End date must be after start date"
                )
        
        logger.debug(f"[UPDATE_TRIP] Updating trip fields: {', '.join(update_data.keys())}")
        for key, value in update_data.items():
            setattr(trip, key, value)
        
        await trip.save()
        logger.info(f"[UPDATE_TRIP] ✓ Trip updated successfully: {trip.id} by {current_user.email}")
        return trip
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[UPDATE_TRIP] ✗ Failed to update trip {trip_id}: {str(e)}")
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
    logger.info(f"[UPDATE_TRIP_STATUS] Status update to '{status}' for trip {trip_id} by {current_user.email}")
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
    logger.info(f"[UPDATE_TRIP_STATUS] ✓ Trip status updated: {trip.id} -> {status}")
    return trip


@router.delete("/{trip_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_trip(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete a trip (requires authentication and ownership)"""
    logger.info(f"[DELETE_TRIP] Delete request for trip {trip_id} from user: {current_user.email}")
    try:
        try:
            trip = await Trip.get(ObjectId(trip_id))
        except InvalidId:
            logger.warning(f"[DELETE_TRIP] ✗ Invalid trip ID format: {trip_id}")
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
            logger.warning(f"[DELETE_TRIP] ✗ Unauthorized delete attempt on trip {trip_id} by {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to delete this trip"
            )
        
        logger.debug(f"[DELETE_TRIP] Deleting trip {trip_id}")
        await trip.delete()
        logger.info(f"[DELETE_TRIP] ✓ Trip deleted successfully: {trip_id} by {current_user.email}")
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
