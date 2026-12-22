"""
Explore router – Community feed of published itineraries.
Supports publishing, browsing, liking, saving, and cloning.
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
from bson import ObjectId
from bson.errors import InvalidId

from backend.dependencies.auth import get_current_user
from backend.models.user import User
from backend.models.trip import Trip
from backend.models.itinerary import Itinerary
from backend.models.explore import PublishedItinerary, ExploreInteraction, InteractionType
from backend.utils.logging_config import logger
import re
from pymongo.errors import DuplicateKeyError

router = APIRouter()


async def _get_published_itinerary(itinerary_id: str) -> PublishedItinerary:
    try:
        published = await PublishedItinerary.get(ObjectId(itinerary_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid published itinerary ID format") from exc
    if not published:
        raise HTTPException(status_code=404, detail="Published itinerary not found")
    return published


# ── Request / Response schemas ────────────────────────────────────────────

class PublishRequest(BaseModel):
    description: Optional[str] = None
    tags: List[str] = []
    cover_image_url: Optional[str] = None


class PublishedItineraryResponse(BaseModel):
    id: str
    trip_id: str
    user_id: str
    user_name: str
    user_avatar: Optional[str] = None
    title: str
    destination: str
    destinations: List[str] = []
    cover_image_url: Optional[str] = None
    description: Optional[str] = None
    daily_schedule: list = []
    duration_days: int = 1
    budget_estimate: Optional[float] = None
    currency: str = "USD"
    tags: List[str] = []
    likes_count: int = 0
    saves_count: int = 0
    views_count: int = 0
    is_featured: bool = False
    published_at: Optional[str] = None
    # Per-viewer state
    liked_by_me: bool = False
    saved_by_me: bool = False


# ── Helpers ───────────────────────────────────────────────────────────────

async def _enrich_with_interaction(
    pub: PublishedItinerary, user_id: str
) -> dict:
    """Add liked_by_me / saved_by_me flags to a published itinerary dict."""
    d = pub.to_dict()
    interactions = await ExploreInteraction.find({
        "user_id": user_id,
        "published_itinerary_id": str(pub.id),
    }).to_list()
    d["liked_by_me"] = any(i.interaction_type == InteractionType.LIKE for i in interactions)
    d["saved_by_me"] = any(i.interaction_type == InteractionType.SAVE for i in interactions)
    return d


# ── Publish ───────────────────────────────────────────────────────────────

@router.post("/publish/{trip_id}")
async def publish_itinerary(
    trip_id: str,
    body: PublishRequest,
    current_user: User = Depends(get_current_user),
):
    """Publish a completed trip's itinerary to the Explore feed."""
    logger.info(f"[EXPLORE] Publish request from {current_user.email} for trip {trip_id}")

    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid trip ID format") from exc
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.owner_id != str(current_user.id):
        raise HTTPException(status_code=403, detail="Only the trip owner can publish")

    # Check not already published
    existing = await PublishedItinerary.find_one({
        "trip_id": trip_id,
        "user_id": str(current_user.id),
    })
    if existing:
        raise HTTPException(status_code=409, detail="This trip is already published")

    # Get itinerary
    itinerary = await Itinerary.find({"trip_id": trip_id}).sort("-version").first_or_none()
    if not itinerary or not itinerary.daily_schedule:
        raise HTTPException(status_code=400, detail="Trip has no itinerary to publish")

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
        cover_image_url=body.cover_image_url,
        description=body.description or trip.description,
        daily_schedule=itinerary.daily_schedule,
        duration_days=duration,
        budget_estimate=trip.budget,
        currency=(current_user.currency_preference or "USD").upper(),  # trip budgets are in the owner's currency
        tags=body.tags,
    )
    await pub.insert()
    trip.is_public = True
    await trip.save()
    logger.info(f"[EXPLORE] Published itinerary {pub.id} for trip {trip_id}")
    return pub.to_dict()


# ── Feed ──────────────────────────────────────────────────────────────────

@router.get("/feed")
async def get_explore_feed(
    destination: Optional[str] = None,
    min_budget: Optional[float] = None,
    max_budget: Optional[float] = None,
    min_days: Optional[int] = None,
    max_days: Optional[int] = None,
    sort_by: str = Query("trending", regex="^(trending|newest|top_rated|budget_low|budget_high)$"),
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=50),
    current_user: User = Depends(get_current_user),
):
    """Paginated explore feed with filters and sorting."""
    query_filters = []

    if destination:
        destination = re.escape(destination)  # user text, not a pattern
        query_filters.append(
            {"$or": [
                {"destination": {"$regex": destination, "$options": "i"}},
                {"destinations": {"$regex": destination, "$options": "i"}},
                {"title": {"$regex": destination, "$options": "i"}},
            ]}
        )
    if min_budget is not None:
        query_filters.append({"budget_estimate": {"$gte": min_budget}})
    if max_budget is not None:
        query_filters.append({"budget_estimate": {"$lte": max_budget}})
    if min_days is not None:
        query_filters.append({"duration_days": {"$gte": min_days}})
    if max_days is not None:
        query_filters.append({"duration_days": {"$lte": max_days}})

    match_stage = {"$and": query_filters} if query_filters else {}

    # Sorting
    sort_map = {
        "trending": [("likes_count", -1), ("published_at", -1)],
        "newest": [("published_at", -1)],
        "top_rated": [("likes_count", -1)],
        "budget_low": [("budget_estimate", 1)],
        "budget_high": [("budget_estimate", -1)],
    }
    sort_spec = sort_map.get(sort_by, sort_map["trending"])

    skip = (page - 1) * limit

    results = await PublishedItinerary.find(
        match_stage if match_stage else {}
    ).sort(sort_spec).skip(skip).limit(limit).to_list()

    total = await PublishedItinerary.find(
        match_stage if match_stage else {}
    ).count()

    # Enrich with user interactions
    items = []
    for pub in results:
        enriched = await _enrich_with_interaction(pub, str(current_user.id))
        items.append(enriched)

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
        "total_pages": (total + limit - 1) // limit,
    }


# ── Detail ────────────────────────────────────────────────────────────────

@router.get("/{itinerary_id}")
async def get_published_itinerary(
    itinerary_id: str,
    current_user: User = Depends(get_current_user),
):
    """Get full detail of a published itinerary. Increments view count."""
    pub = await _get_published_itinerary(itinerary_id)

    # Increment views atomically (concurrent viewers would otherwise overwrite each other)
    await PublishedItinerary.get_motor_collection().update_one({"_id": pub.id}, {"$inc": {"views_count": 1}})
    pub.views_count += 1

    enriched = await _enrich_with_interaction(pub, str(current_user.id))
    return enriched


# ── Like / Save ───────────────────────────────────────────────────────────

async def _toggle_interaction(pub: PublishedItinerary, user_id: str, kind: InteractionType, counter: str) -> tuple[bool, int]:
    """Toggle a like/save and return (now_active, count). The count is recounted, so races can't skew it."""
    key = {"user_id": user_id, "published_itinerary_id": str(pub.id), "interaction_type": kind.value}
    removed = await ExploreInteraction.get_motor_collection().delete_one(key)
    active = removed.deleted_count == 0
    if active:
        try:
            await ExploreInteraction(user_id=user_id, published_itinerary_id=str(pub.id), interaction_type=kind).insert()
        except DuplicateKeyError:
            pass  # a concurrent request already added it
    count = await ExploreInteraction.find({"published_itinerary_id": str(pub.id), "interaction_type": kind.value}).count()
    await PublishedItinerary.get_motor_collection().update_one({"_id": pub.id}, {"$set": {counter: count}})
    return active, count


@router.post("/{itinerary_id}/like")
async def toggle_like(
    itinerary_id: str,
    current_user: User = Depends(get_current_user),
):
    """Toggle like on a published itinerary."""
    pub = await _get_published_itinerary(itinerary_id)
    liked, count = await _toggle_interaction(pub, str(current_user.id), InteractionType.LIKE, "likes_count")
    return {"liked": liked, "likes_count": count}


@router.post("/{itinerary_id}/save")
async def toggle_save(
    itinerary_id: str,
    current_user: User = Depends(get_current_user),
):
    """Toggle save/bookmark on a published itinerary."""
    pub = await _get_published_itinerary(itinerary_id)
    saved, count = await _toggle_interaction(pub, str(current_user.id), InteractionType.SAVE, "saves_count")
    return {"saved": saved, "saves_count": count}


# ── Saved ─────────────────────────────────────────────────────────────────

@router.get("/saved/list")
async def get_saved_itineraries(
    page: int = Query(1, ge=1),
    limit: int = Query(12, ge=1, le=50),
    current_user: User = Depends(get_current_user),
):
    """Get current user's saved/bookmarked published itineraries."""
    skip = (page - 1) * limit

    saves = await ExploreInteraction.find({
        "user_id": str(current_user.id),
        "interaction_type": InteractionType.SAVE.value,
    }).sort([("created_at", -1)]).skip(skip).limit(limit).to_list()

    total = await ExploreInteraction.find({
        "user_id": str(current_user.id),
        "interaction_type": InteractionType.SAVE.value,
    }).count()

    items = []
    for save_record in saves:
        try:
            pub = await PublishedItinerary.get(ObjectId(save_record.published_itinerary_id))
        except InvalidId:
            pub = None
        if pub:
            enriched = await _enrich_with_interaction(pub, str(current_user.id))
            items.append(enriched)

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
        "total_pages": (total + limit - 1) // limit,
    }


# ── Clone ─────────────────────────────────────────────────────────────────

@router.post("/{itinerary_id}/clone")
async def clone_itinerary(
    itinerary_id: str,
    current_user: User = Depends(get_current_user),
):
    """Clone a published itinerary into the user's own trips."""
    pub = await _get_published_itinerary(itinerary_id)

    # Keep the plan's length and give it real, future dates (a month out) the owner can change.
    import copy
    from datetime import timedelta
    from backend.models.trip import TripStatus
    from backend.routers.trip import _attach_default_questionnaire

    days = max(len(pub.daily_schedule or []), pub.duration_days or 1, 1)
    start = datetime.combine((datetime.utcnow() + timedelta(days=30)).date(), datetime.min.time())
    end = start + timedelta(days=days - 1)
    schedule = copy.deepcopy(pub.daily_schedule or [])
    for i, day in enumerate(schedule):
        if isinstance(day, dict):
            day["day"] = i + 1
            day["date"] = (start + timedelta(days=i)).strftime("%Y-%m-%d")

    home = current_user.hometown.label if getattr(current_user, "hometown", None) else None
    # Two trips with the same name in the sidebar can't be told apart.
    name = pub.title
    if await Trip.find_one({"owner_id": str(current_user.id), "name": name}):
        name = f"{pub.title} (copy)"[:100]
    new_trip = Trip(
        name=name,
        start_date=start,
        end_date=end,
        origin=home or (pub.destinations[0] if pub.destinations else ""),
        destinations=pub.destinations,
        description=f"Based on {pub.user_name}'s itinerary on Explore. Change the dates to suit you.",
        budget=pub.budget_estimate,
        owner_id=str(current_user.id),
        owner_email=current_user.email,
        status=TripStatus.PLANNING,
    )
    await new_trip.insert()
    await _attach_default_questionnaire(new_trip, current_user)

    # Create itinerary copy
    new_itin = Itinerary(
        trip_id=str(new_trip.id),
        daily_schedule=schedule,
    )
    await new_itin.insert()

    logger.info(f"[EXPLORE] User {current_user.email} cloned {itinerary_id} → trip {new_trip.id}")
    return {
        "trip_id": str(new_trip.id),
        "message": "Copied to your trips. Change the dates to suit you.",
    }


# ── Unpublish ─────────────────────────────────────────────────────────────

@router.delete("/{itinerary_id}")
async def unpublish_itinerary(
    itinerary_id: str,
    current_user: User = Depends(get_current_user),
):
    """Remove a published itinerary (owner only)."""
    pub = await _get_published_itinerary(itinerary_id)
    if pub.user_id != str(current_user.id):
        raise HTTPException(status_code=403, detail="Only the author can unpublish")

    # Clean up interactions
    await ExploreInteraction.find({"published_itinerary_id": str(pub.id)}).delete()

    await pub.delete()
    try:
        trip = await Trip.get(ObjectId(pub.trip_id))
    except InvalidId:
        trip = None
    if trip:
        trip.is_public = False
        await trip.save()
    logger.info(f"[EXPLORE] Unpublished itinerary {itinerary_id}")
    return {"message": "Itinerary unpublished"}
