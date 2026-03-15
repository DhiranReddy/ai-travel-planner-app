"""Maps router for trip-focused geolocation endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from bson import ObjectId
from bson.errors import InvalidId
from typing import Dict, List, Tuple
from urllib.parse import quote_plus

from dependencies.auth import get_current_user
from models.itinerary import Itinerary
from models.trip import Trip
from schemas.maps import TripMapLocation, TripMapResponse
from services.external_api_service import google_maps
from utils.logging_config import logger

router = APIRouter()


def _collect_trip_locations(trip: Trip, itinerary: Itinerary | None) -> List[Tuple[str, str, int | None]]:
    seen: set[tuple[str, str, int | None]] = set()
    points: List[Tuple[str, str, int | None]] = []

    for dest in (trip.destinations or []):
        if not dest:
            continue
        key = (dest, "destination", None)
        if key not in seen:
            seen.add(key)
            points.append(key)

    if not itinerary:
        return points

    for day in (itinerary.daily_schedule or []):
        day_num = day.get("day")
        for act in day.get("activities", []) or []:
            location = act.get("location")
            if not location:
                continue
            key = (location, "activity", day_num)
            if key not in seen:
                seen.add(key)
                points.append(key)

        for restaurant in day.get("restaurants", []) or []:
            rest_name = restaurant.get("name")
            rest_address = restaurant.get("address")
            label = f"{rest_name} {rest_address}".strip() if rest_name else rest_address
            if not label:
                continue
            key = (label, "restaurant", day_num)
            if key not in seen:
                seen.add(key)
                points.append(key)

        for attraction in day.get("attractions", []) or []:
            attr_name = attraction.get("name")
            attr_address = attraction.get("address")
            label = f"{attr_name} {attr_address}".strip() if attr_name else attr_address
            if not label:
                continue
            key = (label, "attraction", day_num)
            if key not in seen:
                seen.add(key)
                points.append(key)

    return points


@router.get("/trip/{trip_id}/locations", response_model=TripMapResponse)
async def get_trip_map_locations(
    trip_id: str,
    current_user=Depends(get_current_user),
):
    """Return map-ready locations extracted from trip and latest itinerary."""
    try:
        trip_obj_id = ObjectId(trip_id)
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format",
        )

    trip = await Trip.get(trip_obj_id)
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found",
        )

    itinerary = await Itinerary.find({"trip_id": trip_id}).sort("-version").first_or_none()
    raw_locations = _collect_trip_locations(trip, itinerary)

    locations: List[TripMapLocation] = []
    has_coordinates = False

    for name, kind, day in raw_locations:
        latitude = None
        longitude = None

        try:
            geo_payload = await google_maps.geocode_address(name)
            first = (geo_payload.get("results") or [None])[0]
            if first and first.get("geometry", {}).get("location"):
                coords = first["geometry"]["location"]
                latitude = coords.get("lat")
                longitude = coords.get("lng")
                if latitude is not None and longitude is not None:
                    has_coordinates = True
        except Exception:
            # Keep a graceful fallback when Google Maps API key is missing/invalid.
            pass

        map_url = f"https://www.google.com/maps/search/?api=1&query={quote_plus(name)}"
        locations.append(
            TripMapLocation(
                name=name,
                kind=kind,
                day=day,
                latitude=latitude,
                longitude=longitude,
                map_url=map_url,
            )
        )

    logger.info(f"[TRIP_MAP_LOCATIONS] trip={trip_id} points={len(locations)} coords={has_coordinates}")

    return TripMapResponse(
        trip_id=trip_id,
        trip_name=trip.name,
        has_coordinates=has_coordinates,
        locations=locations,
    )
