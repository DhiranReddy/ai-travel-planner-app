"""
Packing list router - handles packing list endpoints
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Optional
from bson import ObjectId
from bson.errors import InvalidId
from datetime import datetime
from collections import defaultdict

from backend.models.packing_list import PackingItem
from backend.models.trip import Trip
from backend.models.participant import Participant
from backend.models.user import User
from backend.schemas.packing_list import (
    PackingItemCreate,
    PackingItemUpdate,
    PackingItemResponse,
    GeneratePackingListRequest,
    PackingListSummary
)
from backend.dependencies.auth import get_current_user
from backend.utils.logging_config import logger
from backend.utils.validators import drop_required_nulls

router = APIRouter()


async def _get_trip_with_access(trip_id: str, current_user: User) -> Trip:
    """Fetch trip and validate owner/accepted participant access."""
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

    user_id = str(current_user.id)
    if trip.owner_id == user_id:
        return trip

    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "user_id": user_id,
            "status": "accepted",
        }
    )
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this trip"
        )

    return trip


@router.post("/generate", status_code=status.HTTP_201_CREATED)
async def generate_packing_list(
    request: GeneratePackingListRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Generate AI-powered packing list based on trip details
    """
    logger.info(f"[GENERATE_PACKING_LIST] Generating for trip {request.trip_id}")
    
    trip = await _get_trip_with_access(request.trip_id, current_user)
    
    # Calculate trip duration
    duration_days = (trip.end_date - trip.start_date).days + 1
    
    # AI-generated packing list based on trip details
    # This is a smart template system - in production you could call an actual AI API
    packing_suggestions = generate_smart_packing_list(
        destinations=trip.destinations,
        duration_days=duration_days,
        trip_description=trip.description,
        categories=request.include_categories,
        international=await _is_international(trip, current_user),
    )

    # Regenerating adds what's missing and drops earlier suggestions that no longer fit (a passport
    # once the trip turns out to be domestic). Anything someone added or already packed stays.
    existing = await PackingItem.find({"trip_id": request.trip_id}).to_list()
    wanted = {s["item"].strip().lower() for s in packing_suggestions}
    have = set()
    for item in existing:
        name = (item.item_name or "").strip().lower()
        if item.is_ai_suggested and not item.is_packed and name not in wanted:
            await item.delete()
        else:
            have.add(name)

    # Create packing items
    created_items = []
    for suggestion in packing_suggestions:
        if suggestion["item"].strip().lower() in have:
            continue
        item = PackingItem(
            trip_id=request.trip_id,
            category=suggestion['category'],
            item_name=suggestion['item'],
            quantity=suggestion.get('quantity', 1),
            notes=suggestion.get('notes'),
            added_by=str(current_user.id),
            is_ai_suggested=True
        )
        await item.insert()
        created_items.append(item.to_dict())
    
    logger.info(f"[GENERATE_PACKING_LIST] OK Generated {len(created_items)} items")
    
    return {
        "message": f"Generated {len(created_items)} packing items",
        "items": created_items
    }


async def _country_code(place: Optional[str]) -> Optional[str]:
    if not place:
        return None
    from backend.routers.maps import nominatim_search

    rows = await nominatim_search({"q": place, "format": "json", "limit": 1, "addressdetails": 1})
    return ((rows or [{}])[0].get("address") or {}).get("country_code") if rows else None


async def _is_international(trip: Trip, user: User) -> Optional[bool]:
    """True/False when both ends could be placed in a country, None when unknown."""
    hometown = getattr(user, "hometown", None)
    if trip.origin:
        here = await _country_code(trip.origin)
    else:  # the hometown already knows its country; no lookup to fail
        here = (getattr(hometown, "country_code", None) or "").lower() or await _country_code(getattr(hometown, "label", None))
    if not here:
        return None
    for dest in trip.destinations or []:
        there = await _country_code(dest)
        if there is None:
            return None
        if there != here:
            return True
    return False


def generate_smart_packing_list(
    destinations: List[str],
    duration_days: int,
    trip_description: Optional[str] = None,
    categories: Optional[List[str]] = None,
    international: Optional[bool] = None,
) -> List[dict]:
    """
    Generate smart packing suggestions based on trip details
    This is a template-based system with intelligent rules
    """
    suggestions = []
    
    # Essential clothing (scaled by duration)
    clothing_items = [
        {"category": "clothing", "item": "Underwear", "quantity": duration_days + 2},
        {"category": "clothing", "item": "Socks", "quantity": duration_days + 2},
        {"category": "clothing", "item": "T-shirts/Tops", "quantity": max(4, duration_days // 2)},
        {"category": "clothing", "item": "Pants/Shorts", "quantity": max(3, duration_days // 3)},
        {"category": "clothing", "item": "Sleepwear", "quantity": 2},
        {"category": "clothing", "item": "Comfortable walking shoes", "quantity": 1},
        {"category": "clothing", "item": "Jacket/Sweater", "quantity": 1},
    ]
    
    # Toiletries
    toiletries = [
        {"category": "toiletries", "item": "Toothbrush & toothpaste", "quantity": 1},
        {"category": "toiletries", "item": "Shampoo & conditioner", "quantity": 1},
        {"category": "toiletries", "item": "Deodorant", "quantity": 1},
        {"category": "toiletries", "item": "Sunscreen", "quantity": 1},
        {"category": "toiletries", "item": "Hand sanitizer", "quantity": 1},
        {"category": "toiletries", "item": "First aid kit", "quantity": 1},
    ]
    
    # Electronics
    electronics = [
        {"category": "electronics", "item": "Phone charger", "quantity": 1},
        {"category": "electronics", "item": "Power bank", "quantity": 1},
        {"category": "electronics", "item": "Camera (optional)", "quantity": 1},
        {"category": "electronics", "item": "Universal adapter", "quantity": 1, "notes": "For international travel"},
        {"category": "electronics", "item": "Headphones", "quantity": 1},
    ]
    
    # Documents: a passport only matters when the trip crosses a border.
    if international is True:
        id_doc = {"category": "documents", "item": "Passport", "quantity": 1, "notes": "Check it's valid for 6 months after you return"}
    elif international is False:
        id_doc = {"category": "documents", "item": "Government photo ID", "quantity": 1}
    else:  # could not tell where home is
        id_doc = {"category": "documents", "item": "Photo ID or passport", "quantity": 1, "notes": "A passport if you are crossing a border"}
    if international is not True:
        electronics = [e for e in electronics if e["item"] != "Universal adapter"]
    documents = [
        id_doc,
        {"category": "documents", "item": "Travel insurance documents", "quantity": 1},
        {"category": "documents", "item": "Booking confirmations", "quantity": 1},
        {"category": "documents", "item": "Emergency contacts list", "quantity": 1},
        {"category": "documents", "item": "Copies of important documents", "quantity": 1},
    ]
    
    # Accessories
    accessories = [
        {"category": "accessories", "item": "Daypack/Backpack", "quantity": 1},
        {"category": "accessories", "item": "Reusable water bottle", "quantity": 1},
        {"category": "accessories", "item": "Sunglasses", "quantity": 1},
        {"category": "accessories", "item": "Travel pillow", "quantity": 1},
        {"category": "accessories", "item": "Laundry bag", "quantity": 1},
    ]
    
    # Medications
    medications = [
        {"category": "medications", "item": "Prescription medications", "quantity": 1, "notes": "Bring enough for entire trip"},
        {"category": "medications", "item": "Pain relievers", "quantity": 1},
        {"category": "medications", "item": "Motion sickness medication", "quantity": 1},
        {"category": "medications", "item": "Allergy medication", "quantity": 1},
    ]
    
    # Add all base suggestions
    suggestions.extend(clothing_items)
    suggestions.extend(toiletries)
    suggestions.extend(electronics)
    suggestions.extend(documents)
    suggestions.extend(accessories)
    suggestions.extend(medications)
    
    # Smart additions based on destination keywords
    destination_lower = " ".join(destinations).lower()
    description_lower = (trip_description or "").lower()
    combined_text = destination_lower + " " + description_lower
    
    # Beach/tropical destinations
    if any(word in combined_text for word in ["beach", "tropical", "island", "resort", "hawaii", "caribbean", "bali"]):
        suggestions.extend([
            {"category": "clothing", "item": "Swimsuit", "quantity": 2},
            {"category": "accessories", "item": "Beach towel", "quantity": 1},
            {"category": "accessories", "item": "Flip flops/Sandals", "quantity": 1},
            {"category": "accessories", "item": "Waterproof phone case", "quantity": 1},
            {"category": "toiletries", "item": "After-sun lotion", "quantity": 1},
        ])
    
    # Cold/winter destinations
    if any(word in combined_text for word in ["snow", "ski", "winter", "cold", "iceland", "norway", "canada"]):
        suggestions.extend([
            {"category": "clothing", "item": "Winter coat", "quantity": 1},
            {"category": "clothing", "item": "Thermal underwear", "quantity": 2},
            {"category": "clothing", "item": "Gloves", "quantity": 1},
            {"category": "clothing", "item": "Hat/Beanie", "quantity": 1},
            {"category": "clothing", "item": "Scarf", "quantity": 1},
            {"category": "clothing", "item": "Snow boots", "quantity": 1},
        ])
    
    # Hiking/adventure trips
    if any(word in combined_text for word in ["hiking", "trekking", "adventure", "mountain", "trail", "camping"]):
        suggestions.extend([
            {"category": "clothing", "item": "Hiking boots", "quantity": 1},
            {"category": "clothing", "item": "Quick-dry clothing", "quantity": 3},
            {"category": "accessories", "item": "Hiking backpack", "quantity": 1},
            {"category": "accessories", "item": "Trekking poles", "quantity": 1},
            {"category": "accessories", "item": "Headlamp/Flashlight", "quantity": 1},
            {"category": "accessories", "item": "Insect repellent", "quantity": 1},
        ])
    
    # Business/formal trips
    if any(word in combined_text for word in ["business", "conference", "meeting", "formal", "work"]):
        suggestions.extend([
            {"category": "clothing", "item": "Business suit/Formal attire", "quantity": 2},
            {"category": "clothing", "item": "Dress shoes", "quantity": 1},
            {"category": "clothing", "item": "Dress shirts", "quantity": 3},
            {"category": "accessories", "item": "Laptop", "quantity": 1},
            {"category": "accessories", "item": "Laptop charger", "quantity": 1},
            {"category": "accessories", "item": "Business cards", "quantity": 1},
        ])
    
    # Filter by categories if specified
    if categories:
        suggestions = [s for s in suggestions if s['category'] in categories]
    
    return suggestions


@router.post("", response_model=PackingItemResponse, status_code=status.HTTP_201_CREATED)
async def create_packing_item(
    item_data: PackingItemCreate,
    current_user: User = Depends(get_current_user)
):
    """Create a packing list item"""
    logger.info(f"[CREATE_PACKING_ITEM] Creating item for trip {item_data.trip_id}")
    
    await _get_trip_with_access(item_data.trip_id, current_user)
    
    item = PackingItem(
        trip_id=item_data.trip_id,
        category=item_data.category,
        item_name=item_data.item_name,
        quantity=item_data.quantity,
        notes=item_data.notes,
        added_by=str(current_user.id),
        is_ai_suggested=item_data.is_ai_suggested
    )
    
    await item.insert()
    logger.info(f"[CREATE_PACKING_ITEM] OK Item created: {item.id}")
    return item.to_dict()


@router.get("/trip/{trip_id}", response_model=List[PackingItemResponse])
async def get_trip_packing_list(
    trip_id: str,
    category: Optional[str] = None,
    is_packed: Optional[bool] = None,
    current_user: User = Depends(get_current_user)
):
    """Get packing list for a trip"""
    logger.info(f"[GET_PACKING_LIST] Fetching for trip {trip_id}")
    
    await _get_trip_with_access(trip_id, current_user)
    
    # Build query
    query = {"trip_id": trip_id}
    if category:
        query["category"] = category
    if is_packed is not None:
        query["is_packed"] = is_packed
    
    items = await PackingItem.find(query).to_list()
    return [item.to_dict() for item in items]


@router.get("/trip/{trip_id}/summary", response_model=PackingListSummary)
async def get_packing_list_summary(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get packing list summary with completion stats"""
    logger.info(f"[PACKING_SUMMARY] Fetching for trip {trip_id}")

    await _get_trip_with_access(trip_id, current_user)
    
    items = await PackingItem.find({"trip_id": trip_id}).to_list()
    
    total_items = len(items)
    packed_items = sum(1 for item in items if item.is_packed)
    remaining_items = total_items - packed_items
    completion_percent = (packed_items / total_items * 100) if total_items > 0 else 0
    
    # Group by category
    by_category = defaultdict(lambda: {"total": 0, "packed": 0, "remaining": 0})
    for item in items:
        by_category[item.category]["total"] += 1
        if item.is_packed:
            by_category[item.category]["packed"] += 1
        else:
            by_category[item.category]["remaining"] += 1
    
    return PackingListSummary(
        total_items=total_items,
        packed_items=packed_items,
        remaining_items=remaining_items,
        completion_percent=round(completion_percent, 1),
        by_category=dict(by_category)
    )


@router.patch("/{item_id}", response_model=PackingItemResponse)
async def update_packing_item(
    item_id: str,
    item_data: PackingItemUpdate,
    current_user: User = Depends(get_current_user)
):
    """Update a packing item"""
    try:
        item = await PackingItem.get(ObjectId(item_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid item ID format"
        )
    
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Packing item not found"
        )

    await _get_trip_with_access(item.trip_id, current_user)
    
    # Update fields
    update_data = drop_required_nulls(PackingItem, item_data.model_dump(exclude_unset=True))
    for field, value in update_data.items():
        setattr(item, field, value)
    
    item.updated_at = datetime.utcnow()
    await item.save()
    
    logger.info(f"[UPDATE_PACKING_ITEM] OK Updated item: {item_id}")
    return item.to_dict()


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_packing_item(
    item_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete a packing item"""
    try:
        item = await PackingItem.get(ObjectId(item_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid item ID format"
        )
    
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Packing item not found"
        )

    await _get_trip_with_access(item.trip_id, current_user)
    
    await item.delete()
    logger.info(f"[DELETE_PACKING_ITEM] OK Deleted item: {item_id}")
