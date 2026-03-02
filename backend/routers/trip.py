"""
Trip router - handles all trip-related endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from bson import ObjectId
from bson.errors import InvalidId

from models.trip import Trip, TripStatus
from models.user import User
from models.participant import Participant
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
            logger.warning(f"[CREATE_TRIP] X Invalid dates for user {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="End date must be after start date"
            )
        
        # Handle destinations - ensure we have at least one
        destinations = trip_data.destinations
        if not destinations:
            if trip_data.destination:
                destinations = [trip_data.destination.strip()]
            else:
                logger.warning(f"[CREATE_TRIP] X No destinations provided by user {current_user.email}")
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="At least one destination is required"
                )
        
        logger.debug(f"[CREATE_TRIP] Validating destinations: {len(destinations)}")
        if len(destinations) == 0:
            logger.warning(f"[CREATE_TRIP] X Empty destinations list from user {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="At least one destination is required"
            )
        
        # Use first destination as origin if not provided
        origin = trip_data.origin if trip_data.origin else destinations[0]
        
        logger.debug(f"[CREATE_TRIP] Creating trip document for user: {current_user.email}")
        trip = Trip(
            name=trip_data.name,
            start_date=trip_data.start_date,
            end_date=trip_data.end_date,
            origin=origin,
            destinations=destinations,
            constraints=trip_data.constraints.model_dump() if trip_data.constraints else None,
            description=trip_data.description,
            budget=trip_data.budget,
            owner_id=str(current_user.id),
            owner_email=current_user.email,
            status=TripStatus.DRAFT
        )
        await trip.insert()
        logger.info(f"[CREATE_TRIP] OK Trip created successfully: {trip.id} by {current_user.email} | Destinations: {', '.join(destinations)}")
        return trip.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[CREATE_TRIP] X Failed to create trip for {current_user.email}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create trip: {str(e)}"
        )


@router.get("", response_model=List[TripResponse])
async def get_all_trips(
    current_user: User = Depends(get_current_user)
):
    """Get all trips for the authenticated user (owned + joined as participant)"""
    logger.info(f"[GET_TRIPS] Fetching all trips for user: {current_user.email}")
    user_id = str(current_user.id)

    # Trips the user owns
    owned_trips = await Trip.find(Trip.owner_id == user_id).to_list()

    # Trips the user joined as a participant (match by user_id or email)
    participant_records = await Participant.find(
        {"$or": [
            {"user_id": user_id},
            {"email": current_user.email}
        ],
        "status": "accepted"}
    ).to_list()

    owned_trip_ids = {str(t.id) for t in owned_trips}
    participant_trip_ids = {
        ObjectId(p.trip_id) for p in participant_records
        if p.trip_id not in owned_trip_ids
    }

    joined_trips = []
    for tid in participant_trip_ids:
        try:
            t = await Trip.get(tid)
            if t:
                joined_trips.append(t)
        except Exception:
            pass

    all_trips = owned_trips + joined_trips
    logger.info(f"[GET_TRIPS] OK Found {len(owned_trips)} owned + {len(joined_trips)} joined trips for user: {current_user.email}")
    return [trip.to_dict() for trip in all_trips]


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
        logger.warning(f"[GET_TRIP] X Invalid trip ID format: {trip_id}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    
    if not trip:
        logger.warning(f"[GET_TRIP] X Trip not found: {trip_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip with ID {trip_id} not found"
        )
    
    # Verify ownership or participation
    logger.debug(f"[GET_TRIP] Verifying access for trip {trip_id}")
    user_id = str(current_user.id)
    is_owner = trip.owner_id == user_id
    if not is_owner:
        participant = await Participant.find_one(
            {"trip_id": trip_id,
             "$or": [{"user_id": user_id}, {"email": current_user.email}],
             "status": "accepted"}
        )
        if not participant:
            logger.warning(f"[GET_TRIP] X Unauthorized access attempt to trip {trip_id} by {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this trip"
            )

    logger.info(f"[GET_TRIP] OK Trip {trip_id} retrieved for user: {current_user.email}")
    return trip.to_dict()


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
            logger.warning(f"[UPDATE_TRIP] X Invalid trip ID format: {trip_id}")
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
                logger.warning(f"[UPDATE_TRIP] X Invalid dates for trip {trip_id}")
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="End date must be after start date"
                )
        
        logger.debug(f"[UPDATE_TRIP] Updating trip fields: {', '.join(update_data.keys())}")
        for key, value in update_data.items():
            setattr(trip, key, value)
        
        await trip.save()
        logger.info(f"[UPDATE_TRIP] OK Trip updated successfully: {trip.id} by {current_user.email}")
        return trip.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[UPDATE_TRIP] X Failed to update trip {trip_id}: {str(e)}")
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
    logger.info(f"[UPDATE_TRIP_STATUS] OK Trip status updated: {trip.id} -> {status}")
    return trip.to_dict()


@router.post("/{trip_id}/duplicate", response_model=TripResponse, status_code=status.HTTP_201_CREATED)
async def duplicate_trip(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Duplicate a trip, creating a new copy in DRAFT status."""
    logger.info(f"[DUPLICATE_TRIP] Request for trip {trip_id} by {current_user.email}")
    try:
        try:
            original = await Trip.get(ObjectId(trip_id))
        except InvalidId:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid trip ID format")

        if not original:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trip not found")

        copy = Trip(
            name=f"{original.name} (Copy)",
            start_date=original.start_date,
            end_date=original.end_date,
            origin=original.origin,
            destinations=list(original.destinations or []),
            description=original.description,
            budget=original.budget,
            constraints=original.constraints,
            owner_id=str(current_user.id),
            owner_email=current_user.email,
            status=TripStatus.DRAFT,
        )
        await copy.insert()
        logger.info(f"[DUPLICATE_TRIP] OK Created copy {copy.id} from {trip_id}")
        return copy.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[DUPLICATE_TRIP] X {str(e)}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to duplicate trip: {str(e)}")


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
            logger.warning(f"[DELETE_TRIP] X Invalid trip ID format: {trip_id}")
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
            logger.warning(f"[DELETE_TRIP] X Unauthorized delete attempt on trip {trip_id} by {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to delete this trip"
            )
        
        logger.debug(f"[DELETE_TRIP] Deleting trip {trip_id}")
        await trip.delete()
        logger.info(f"[DELETE_TRIP] OK Trip deleted successfully: {trip_id} by {current_user.email}")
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
