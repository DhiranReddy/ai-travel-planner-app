"""
Trip router - handles all trip-related endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from typing import List, Optional
from bson import ObjectId
from bson.errors import InvalidId

from backend.models.trip import Trip, TripStatus
from backend.models.user import User
from backend.models.participant import Participant
from backend.models.participant import ParticipantStatus
from backend.models.itinerary import Itinerary
from backend.models.expense import Expense
from backend.models.explore import PublishedItinerary
from backend.services.currency_service import currency_service
from backend.schemas.trip import CreateTripRequest, UpdateTripRequest, TripResponse
from backend.dependencies.auth import get_current_user
from backend.utils.logging_config import logger
from backend.utils.rate_limiter import limiter, get_rate_limit
from backend.utils.validators import drop_required_nulls
from backend.services.share_service import (
    apply_share_settings,
    sanitize_share_settings,
    verify_share_password,
)
from collections import defaultdict
from datetime import date, datetime, timedelta
import re
import secrets

router = APIRouter()


async def _latest_itinerary(trip_id: str):
    """Versions are separate documents; the newest is what sharing and publishing should show."""
    return await Itinerary.find({"trip_id": trip_id}).sort("-version").first_or_none()


async def _owner_currency(trip: Trip) -> str:
    """Trip budgets carry no currency; they are entered in the owner's preferred one."""
    try:
        owner = await User.get(ObjectId(trip.owner_id))
    except InvalidId:
        owner = None
    return ((owner.currency_preference if owner else None) or "USD").upper()


async def _unknown_places(places: list[str]) -> list[str]:
    """Destinations OpenStreetMap has never heard of. A lookup that fails (OSM down) passes."""
    from backend.routers.maps import _nominatim

    unknown = []
    for place in places:
        text = (place or "").strip()
        if not re.search(r"[^\W\d_]", text):  # no letters at all
            unknown.append(text)
            continue
        found = await _nominatim(text)
        if found is not None and found[0] is None:
            unknown.append(text)
    return unknown


async def _check_new_trip_inputs(destinations: list[str], start: Optional[date]) -> None:
    """Reject a start date in the past and destinations that don't exist."""
    if start is not None and start < date.today() - timedelta(days=1):  # a day of slack for time zones
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Pick a start date from today onwards.")
    unknown = await _unknown_places(destinations)
    if unknown:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"We couldn't find “{unknown[0]}”. Check the spelling, or add the country, like “Jaipur, India”.",
        )


async def _get_trip_with_access(trip_id: str, user: User) -> Trip:
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid trip ID format") from exc
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.owner_id == str(user.id):
        return trip
    participant = await Participant.find_one({
        "trip_id": str(trip.id),
        "user_id": str(user.id),
        "status": ParticipantStatus.ACCEPTED.value,
    })
    if not participant:
        raise HTTPException(status_code=403, detail="You do not have access to this trip")
    return trip


class ShareSettingsUpdate(BaseModel):
    allow_viewing: bool | None = None
    allow_downloading: bool | None = None
    requires_password: bool | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)


class SharedTripAccessRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)


@router.post("", response_model=TripResponse, status_code=status.HTTP_201_CREATED)
@limiter.limit("30/hour")  # each trip unlocks AI generations; stops scripted trip spam
async def create_trip(
    request: Request,
    trip_data: CreateTripRequest,
    current_user: User = Depends(get_current_user)
):
    """Create a new trip (requires authentication)"""
    logger.info(f"[CREATE_TRIP] Trip creation request from user: {current_user.email}")
    try:
        # Additional validation
        logger.debug(f"[CREATE_TRIP] Validating trip dates: {trip_data.start_date} to {trip_data.end_date}")
        if trip_data.end_date < trip_data.start_date:
            logger.warning(f"[CREATE_TRIP] X Invalid dates for user {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="End date can't be before the start date"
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
        
        await _check_new_trip_inputs(destinations, trip_data.start_date)

        # Trips start from home unless the form says otherwise.
        home = current_user.hometown.label if current_user.hometown else None
        origin = trip_data.origin or home or destinations[0]
        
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
            status=TripStatus.PLANNING
        )
        await trip.insert()
        await _attach_default_questionnaire(trip, current_user)
        logger.info(f"[CREATE_TRIP] OK Trip created successfully: {trip.id} by {current_user.email} | Destinations: {', '.join(destinations)}")
        return trip.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[CREATE_TRIP] X Failed to create trip for {current_user.email}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create trip"
        )


@router.get("", response_model=List[TripResponse])
async def get_all_trips(
    current_user: User = Depends(get_current_user)
):
    """Get all trips for the authenticated user (owned + joined as participant)"""
    logger.info(f"[GET_TRIPS] Fetching all trips for user: {current_user.email}")
    user_id = str(current_user.id)

    # Trips the user owns
    owned_trips = await Trip.find({"owner_id": user_id}).to_list()

    # Trips the user joined as a participant
    participant_records = await Participant.find(
        {"user_id": user_id, "status": "accepted"}
    ).to_list()

    owned_trip_ids = {str(t.id) for t in owned_trips}
    participant_trip_ids = set()
    for participant in participant_records:
        if participant.trip_id in owned_trip_ids:
            continue
        try:
            participant_trip_ids.add(ObjectId(participant.trip_id))
        except (InvalidId, TypeError):
            logger.warning(
                f"[GET_TRIPS] Skipping invalid participant trip_id '{participant.trip_id}' for user {current_user.email}"
            )

    joined_trips = []
    for tid in participant_trip_ids:
        try:
            t = await Trip.get(tid)
            if t:
                joined_trips.append(t)
        except Exception as exc:
            logger.warning(f"[GET_TRIPS] Failed to load joined trip {tid}: {exc}")

    all_trips = owned_trips + joined_trips
    logger.info(f"[GET_TRIPS] OK Found {len(owned_trips)} owned + {len(joined_trips)} joined trips for user: {current_user.email}")
    joined_trip_ids = {str(trip.id) for trip in joined_trips}
    trips_data = []
    for trip in all_trips:
        data = trip.to_dict()
        if str(trip.id) in joined_trip_ids:
            data.pop("share_token", None)
            data.pop("share_settings", None)
        trips_data.append(data)
    return trips_data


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
        participant = await Participant.find_one({
            "trip_id": str(trip.id),
            "user_id": user_id,
            "status": ParticipantStatus.ACCEPTED.value,
        })
        if not participant:
            logger.warning(f"[GET_TRIP] X Unauthorized access attempt to trip {trip_id} by {current_user.email}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this trip"
            )

    logger.info(f"[GET_TRIP] OK Trip {trip_id} retrieved for user: {current_user.email}")
    response = trip.to_dict()
    if not is_owner:
        response.pop("share_token", None)
        response.pop("share_settings", None)
    return response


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
        
        update_data = trip_data.model_dump(exclude_unset=True, exclude={"constraints", "destination"})
        update_data = drop_required_nulls(Trip, update_data)
        # The edit form sends a single `destination`; the model stores a list.
        if trip_data.destination and trip_data.destination.strip() and not trip_data.destinations:
            update_data["destinations"] = [trip_data.destination.strip()]
        if "destinations" in update_data and not update_data["destinations"]:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="At least one destination is required")
        # setattr skips model validation, so store dates the way create does (datetime at midnight).
        for field in ("start_date", "end_date"):
            if update_data.get(field) is not None:
                update_data[field] = datetime.combine(update_data[field], datetime.min.time())
        if trip_data.constraints:
            update_data["constraints"] = trip_data.constraints.model_dump()
        
        # Validate dates if being updated
        if "start_date" in update_data or "end_date" in update_data:
            logger.debug(f"[UPDATE_TRIP] Validating updated dates for trip {trip_id}")
            start = update_data.get("start_date", trip.start_date)
            end = update_data.get("end_date", trip.end_date)
            if end < start:
                logger.warning(f"[UPDATE_TRIP] X Invalid dates for trip {trip_id}")
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="End date can't be before the start date"
                )
        
        # Only what changed is checked: an existing trip may already be under way.
        old_start = trip.start_date.date() if isinstance(trip.start_date, datetime) else trip.start_date
        new_start = trip_data.start_date if trip_data.start_date and trip_data.start_date != old_start else None
        new_places = [d for d in update_data.get("destinations") or [] if d not in (trip.destinations or [])]
        if new_start or new_places:
            await _check_new_trip_inputs(new_places, new_start)

        is_public_changed = "is_public" in update_data and update_data["is_public"] != trip.is_public
        
        logger.debug(f"[UPDATE_TRIP] Updating trip fields: {', '.join(update_data.keys())}")
        for key, value in update_data.items():
            setattr(trip, key, value)
            
        if is_public_changed:
            if trip.is_public:
                existing = await PublishedItinerary.find_one({
                    "trip_id": str(trip.id),
                    "user_id": str(current_user.id),
                })
                if not existing:
                    itinerary = await _latest_itinerary(str(trip.id))
                    if not itinerary or not itinerary.daily_schedule:
                        # Revert if no itinerary
                        trip.is_public = False
                        raise HTTPException(status_code=400, detail="Generate a plan for this trip first, then publish it.")
                    
                    destination = trip.destinations[0] if trip.destinations else trip.origin
                    duration = len(itinerary.daily_schedule)

                    pub = PublishedItinerary(
                        trip_id=trip_id,
                        user_id=str(current_user.id),
                        user_name=current_user.name,
                        user_avatar=current_user.avatar_url,
                        title=trip.name,
                        destination=destination,
                        destinations=trip.destinations,
                        cover_image_url=None, 
                        description=trip.description,
                        daily_schedule=itinerary.daily_schedule,
                        duration_days=duration,
                        budget_estimate=trip.budget,
                        currency=(current_user.currency_preference or "USD").upper(),
                        tags=[],
                    )
                    await pub.insert()
            else:
                await PublishedItinerary.find({"trip_id": str(trip.id)}).delete()
        
        await trip.save()
        logger.info(f"[UPDATE_TRIP] OK Trip updated successfully: {trip.id} by {current_user.email}")
        return trip.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[UPDATE_TRIP] X Failed to update trip {trip_id}: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to update trip"
        )


@router.put("/{trip_id}/status", response_model=TripResponse)
async def update_trip_status(
    trip_id: str,
    new_status: TripStatus = Query(..., alias="status"),
    current_user: User = Depends(get_current_user)
):
    """Update trip status (requires authentication and ownership)"""
    logger.info(f"[UPDATE_TRIP_STATUS] Status update to '{new_status}' for trip {trip_id} by {current_user.email}")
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
    
    trip.status = new_status
    await trip.save()
    logger.info(f"[UPDATE_TRIP_STATUS] OK Trip status updated: {trip.id} -> {new_status}")
    return trip.to_dict()


@router.post("/{trip_id}/duplicate", response_model=TripResponse, status_code=status.HTTP_201_CREATED)
async def duplicate_trip(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Duplicate a trip, creating a new copy in planning status."""
    logger.info(f"[DUPLICATE_TRIP] Request for trip {trip_id} by {current_user.email}")
    try:
        original = await _get_trip_with_access(trip_id, current_user)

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
            status=TripStatus.PLANNING,
        )
        await copy.insert()
        await _attach_default_questionnaire(copy, current_user)
        logger.info(f"[DUPLICATE_TRIP] OK Created copy {copy.id} from {trip_id}")
        return copy.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"[DUPLICATE_TRIP] X {str(e)}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to duplicate trip")


async def _attach_default_questionnaire(trip: Trip, current_user: User) -> None:
    """Give a new trip its preferences questionnaire, or undo the trip if that fails.

    MongoDB on the free tier has no multi-document transactions, so the trip is
    removed again rather than left without the questionnaire the plan depends on.
    """
    from backend.services.default_questionnaire import build_default_questionnaire
    try:
        await build_default_questionnaire(str(trip.id), str(current_user.id)).insert()
    except Exception:
        await trip.delete()
        raise


async def _delete_trip_data(trip_id: str) -> None:
    """Remove everything that belongs to a trip. Passport stamps stay: they are the user's travel history."""
    from backend.models.advanced_expense import AdvancedExpense
    from backend.models.chat_memory import ChatMemory
    from backend.models.file import File
    from backend.models.group_vote import GroupVote
    from backend.models.invitation import Invitation
    from backend.models.packing_list import PackingItem
    from backend.models.questionnaire import Questionnaire, QuestionnaireResponse
    from backend.models.settlement_transfer import SettlementTransfer
    from backend.models.weather import DailyForecast
    from backend.services.file_storage_service import file_storage

    for db_file in await File.find({"trip_id": trip_id}).to_list():
        if not await file_storage.delete_file(db_file.file_path):
            logger.error(f"[DELETE_TRIP] Could not delete stored object {db_file.file_path}")
    questionnaire_ids = [str(q.id) for q in await Questionnaire.find({"trip_id": trip_id}).to_list()]
    if questionnaire_ids:
        await QuestionnaireResponse.find({"questionnaire_id": {"$in": questionnaire_ids}}).delete()
    for model in (File, Questionnaire, PublishedItinerary, Participant, Invitation, Expense, AdvancedExpense,
                  SettlementTransfer, Itinerary, GroupVote, PackingItem, ChatMemory, DailyForecast):
        await model.find({"trip_id": trip_id}).delete()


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
        await _delete_trip_data(str(trip.id))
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
            detail="Failed to delete trip"
        )


@router.get("/{trip_id}/timeline")
async def get_trip_timeline(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Get trip timeline with activities and expenses organized by date.
    Returns a calendar view of the entire trip.
    """
    logger.info(f"[GET_TIMELINE] Fetching timeline for trip {trip_id}")
    
    trip = await _get_trip_with_access(trip_id, current_user)

    # Get latest itinerary
    itineraries = await Itinerary.find({"trip_id": str(trip.id)}).sort("-version").to_list()
    latest_itinerary = itineraries[0] if itineraries else None
    
    # Get all expenses
    expenses = await Expense.find({"trip_id": str(trip.id)}).to_list()
    
    # Organize activities by date
    timeline_data = defaultdict(lambda: {"activities": [], "expenses": [], "total_cost": 0})
    
    # Add itinerary activities
    if latest_itinerary and latest_itinerary.daily_schedule:
        for day_schedule in latest_itinerary.daily_schedule:
            day_date = day_schedule.get("date")
            if day_date:
                activities = day_schedule.get("activities", [])
                timeline_data[day_date]["activities"].extend(activities)
                timeline_data[day_date]["day_number"] = day_schedule.get("day", 0)
    
    # Day totals are shown in the viewer's currency, like the expense summary.
    currency = (current_user.currency_preference or "USD").upper()

    # Add expenses
    for expense in expenses:
        expense_date = expense.date.date().isoformat() if expense.date else None
        if expense_date:
            timeline_data[expense_date]["expenses"].append({
                "id": str(expense.id),
                "title": expense.title,
                "amount": expense.amount,
                "currency": expense.currency,
                "category": expense.category,
                "location": expense.location
            })
            try:
                converted = (await currency_service.convert(expense.amount, expense.currency, currency))["converted_amount"]
            except Exception as e:
                logger.warning(f"[GET_TIMELINE] Conversion {expense.currency}->{currency} failed: {e}")
                converted = expense.amount
            timeline_data[expense_date]["total_cost"] += converted
    
    # Convert to list and sort by date
    timeline = []
    for date_str, data in sorted(timeline_data.items()):
        timeline.append({
            "date": date_str,
            "day_number": data.get("day_number"),
            "activities": data["activities"],
            "expenses": data["expenses"],
            "total_cost": round(data["total_cost"], 2)
        })
    
    return {
        "trip_id": trip_id,
        "trip_name": trip.name,
        "start_date": trip.start_date.isoformat() if trip.start_date else None,
        "end_date": trip.end_date.isoformat() if trip.end_date else None,
        "currency": currency,
        "timeline": timeline
    }


@router.post("/{trip_id}/share")
async def generate_share_link(
    trip_id: str,
    share_settings: ShareSettingsUpdate | None = None,
    current_user: User = Depends(get_current_user)
):
    """
    Generate a shareable link for the trip.
    """
    logger.info(f"[GENERATE_SHARE] Generating share link for trip {trip_id}")
    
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
    
    # Verify ownership
    if trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the trip owner can generate share links"
        )
    
    # Generate unique share token if not exists
    if not trip.share_token:
        trip.share_token = secrets.token_urlsafe(32)
    
    # An unlisted token link is separate from publication in Explore.
    if share_settings:
        try:
            trip.share_settings, trip.share_password_hash = apply_share_settings(
                trip.share_settings,
                trip.share_password_hash,
                share_settings.model_dump(exclude_unset=True),
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    
    await trip.save()
    return {
        "share_token": trip.share_token,
        "share_url": f"/shared/trips/{trip.share_token}",
        "share_enabled": True,
        "is_public": trip.is_public,
        "share_settings": sanitize_share_settings(trip.share_settings),
    }


@router.put("/{trip_id}/share/settings")
async def update_share_settings(
    trip_id: str,
    share_settings: ShareSettingsUpdate,
    current_user: User = Depends(get_current_user)
):
    """
    Update sharing settings for a trip.
    """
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
    
    # Verify ownership
    if trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the trip owner can update share settings"
        )
    
    try:
        trip.share_settings, trip.share_password_hash = apply_share_settings(
            trip.share_settings,
            trip.share_password_hash,
            share_settings.model_dump(exclude_unset=True),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    await trip.save()
    
    return {"message": "Share settings updated", "share_settings": sanitize_share_settings(trip.share_settings)}


@router.delete("/{trip_id}/share")
async def revoke_share_link(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Revoke the share link for a trip.
    """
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
    
    # Verify ownership
    if trip.owner_id != str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the trip owner can revoke share links"
        )
    
    trip.share_token = None
    trip.share_password_hash = None
    if getattr(trip, "share_settings", None):
        trip.share_settings = {**trip.share_settings, "requires_password": False}
    await trip.save()
    
    return {"message": "Share link revoked"}


@router.get("/shared/{share_token}")
async def get_shared_trip(share_token: str):
    """
    Get an unlisted shared trip by token. Explore publication is independent.
    """
    return await _get_shared_trip_payload(share_token)


@router.post("/shared/{share_token}/access")
@limiter.limit(get_rate_limit("auth"))  # throttles password guessing per IP
async def access_password_protected_trip(
    request: Request,
    share_token: str,
    access: SharedTripAccessRequest,
):
    """Verify a password before returning a password-protected shared trip."""
    return await _get_shared_trip_payload(share_token, access.password)


async def _get_shared_trip_payload(share_token: str, password: str | None = None):
    trip = await Trip.find_one({"share_token": share_token})
    
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Shared trip not found or link has expired"
        )

    settings = sanitize_share_settings(trip.share_settings)
    if not settings["allow_viewing"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Viewing is disabled for this link")
    if settings["requires_password"]:
        # Opportunistically migrate legacy plaintext passwords and clear the old value.
        if not trip.share_password_hash and (trip.share_settings or {}).get("password"):
            trip.share_settings, trip.share_password_hash = apply_share_settings(
                trip.share_settings, None, {}
            )
            await trip.save()
        if password is None:
            raise HTTPException(status_code=status.HTTP_428_PRECONDITION_REQUIRED, detail="A share password is required")
        if not verify_share_password(password, trip.share_password_hash):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incorrect share password")

    itinerary = await _latest_itinerary(str(trip.id))
    
    # Return limited trip information for public viewing
    return {
        "id": str(trip.id),
        "name": trip.name,
        "start_date": trip.start_date.isoformat() if trip.start_date else None,
        "end_date": trip.end_date.isoformat() if trip.end_date else None,
        "destinations": trip.destinations,
        "description": trip.description,
        "budget": trip.budget,
        "currency": await _owner_currency(trip),
        "daily_schedule": itinerary.daily_schedule if itinerary else [],
        "share_settings": settings,
    }


@router.get("/{trip_id}/budget-alerts")
async def get_budget_alerts(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Get budget alerts for a trip based on expense tracking.
    Returns warnings when budget thresholds are exceeded.
    """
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
    
    # Verify access (owner or participant)
    if trip.owner_id != str(current_user.id):
        participant = await Participant.find_one({
            "trip_id": str(trip.id),
            "user_id": str(current_user.id),
            "status": ParticipantStatus.ACCEPTED.value,
        })
        if not participant:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You don't have access to this trip"
            )
    
    # Get all expenses for this trip
    expenses = await Expense.find({"trip_id": str(trip.id)}).to_list()
    # The budget has no currency of its own; like the expense summary, use the viewer's.
    currency = (current_user.currency_preference or "USD").upper()
    amounts = []
    for expense in expenses:
        try:
            amounts.append((await currency_service.convert(expense.amount, expense.currency, currency))["converted_amount"])
        except Exception as e:
            logger.warning(f"[BUDGET_ALERTS] Conversion {expense.currency}->{currency} failed: {e}")
            amounts.append(expense.amount)
    total_expenses = sum(amounts)
    
    alerts = []
    
    # Check if trip has a budget set
    if not trip.budget or trip.budget <= 0:
        return {
            "trip_id": str(trip.id),
            "trip_name": trip.name,
            "has_budget": False,
            "currency": currency,
            "alerts": [],
            "message": "No budget set for this trip"
        }
    
    budget = trip.budget
    utilization_percent = (total_expenses / budget) * 100 if budget > 0 else 0
    remaining = budget - total_expenses
    
    # Generate alerts based on thresholds
    if utilization_percent >= 100:
        alerts.append({
            "level": "critical",
            "title": "Budget Exceeded",
            "message": f"You've exceeded your budget by {abs(remaining):.2f} {currency}",
            "utilization": round(utilization_percent, 2)
        })
    elif utilization_percent >= 90:
        alerts.append({
            "level": "warning",
            "title": "Budget Almost Exceeded",
            "message": f"You've used {utilization_percent:.1f}% of your budget. Only {remaining:.2f} {currency} remaining.",
            "utilization": round(utilization_percent, 2)
        })
    elif utilization_percent >= 75:
        alerts.append({
            "level": "info",
            "title": "Budget Alert",
            "message": f"You've used {utilization_percent:.1f}% of your budget. {remaining:.2f} {currency} remaining.",
            "utilization": round(utilization_percent, 2)
        })
    
    # Check for high-value expenses (over 20% of budget in a single expense)
    high_value_threshold = budget * 0.2
    high_value_expenses = [a for a in amounts if a >= high_value_threshold]
    
    if high_value_expenses:
        alerts.append({
            "level": "info",
            "title": "Large Expenses Detected",
            "message": f"{len(high_value_expenses)} expense(s) over {high_value_threshold:.2f} {currency} detected",
            "utilization": None
        })
    
    return {
        "trip_id": str(trip.id),
        "trip_name": trip.name,
        "has_budget": True,
        "currency": currency,
        "budget": budget,
        "total_expenses": round(total_expenses, 2),
        "remaining": round(remaining, 2),
        "utilization_percent": round(utilization_percent, 2),
        "alerts": alerts,
        "expense_count": len(expenses)
    }

