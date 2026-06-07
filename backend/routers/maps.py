"""Maps router for trip-focused geolocation endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from bson import ObjectId
from bson.errors import InvalidId
from typing import Dict, List, Tuple
from urllib.parse import quote_plus
import httpx
import re
import asyncio

from backend.dependencies.auth import get_current_user
from backend.models.itinerary import Itinerary
from backend.models.participant import Participant
from backend.models.trip import Trip
from backend.schemas.maps import TripMapLocation, TripMapResponse
from backend.services.external_api_service import google_maps
from backend.utils.logging_config import logger

router = APIRouter()


async def _get_trip_with_access(trip_id: str, current_user) -> Trip:
    """Fetch trip and validate owner/accepted participant access."""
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

    user_id = str(current_user.id)
    if trip.owner_id == user_id:
        return trip

    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "$or": [{"user_id": user_id}, {"email": current_user.email}],
            "status": "accepted",
        }
    )
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this trip",
        )

    return trip


def _to_day_number(value: object) -> int | None:
    """Normalize day values like 1, "1", or "Day 1" into an integer."""
    if isinstance(value, int):
        return value
    if isinstance(value, str):
        match = re.search(r"\d+", value)
        if match:
            try:
                return int(match.group(0))
            except ValueError:
                return None
    return None


def _first_non_empty(*values: object) -> str | None:
    """Return first non-empty string value from arbitrary inputs."""
    for value in values:
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def _normalize_location_text(value: str) -> str:
    """Clean noisy activity text so geocoding gets a better location query."""
    text = value.strip()
    if not text:
        return ""

    # Prefer the right side for labels like "Morning: Eiffel Tower".
    if ":" in text:
        right = text.split(":", 1)[1].strip()
        if right:
            text = right

    return text


def _add_unique_point(
    seen: set[tuple[str, str, int | None]],
    points: List[Tuple[str, str, int | None]],
    label: str | None,
    kind: str,
    day: int | None,
) -> None:
    """Add a location point if it is non-empty and not already collected."""
    if not label:
        return

    normalized = _normalize_location_text(label)
    if not normalized:
        return

    key = (normalized, kind, day)
    if key in seen:
        return

    seen.add(key)
    points.append(key)


async def _geocode_with_fallback(name: str) -> tuple[float | None, float | None]:
    """Try Google geocoding first, then fallback to OpenStreetMap Nominatim."""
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
                return latitude, longitude
    except Exception as exc:
        logger.warning(f"[MAPS_GEOCODE] Primary geocode failed for '{name}': {exc}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                "https://nominatim.openstreetmap.org/search",
                params={"q": name, "format": "json", "limit": 1},
                headers={"User-Agent": "Surfr-Travel-Planner/1.0"},
            )
            response.raise_for_status()
            payload = response.json()
            first = payload[0] if payload else None
            if first:
                latitude = float(first.get("lat")) if first.get("lat") is not None else None
                longitude = float(first.get("lon")) if first.get("lon") is not None else None
    except Exception as exc:
        logger.warning(f"[MAPS_GEOCODE] Fallback geocode failed for '{name}': {exc}")

    return latitude, longitude


def _collect_trip_locations(trip: Trip, itinerary: Itinerary | None) -> List[Tuple[str, str, int | None]]:
    seen: set[tuple[str, str, int | None]] = set()
    points: List[Tuple[str, str, int | None]] = []

    for dest in (trip.destinations or []):
        if not dest:
            continue
        _add_unique_point(seen, points, dest, "destination", None)

    if not itinerary:
        return points

    for day in (itinerary.daily_schedule or []):
        if not isinstance(day, dict):
            continue

        day_num = _to_day_number(
            _first_non_empty(
                day.get("day"),
                day.get("day_number"),
                day.get("dayIndex"),
            )
            if isinstance(day.get("day"), str) or isinstance(day.get("day_number"), str) or isinstance(day.get("dayIndex"), str)
            else (day.get("day") if day.get("day") is not None else (day.get("day_number") if day.get("day_number") is not None else day.get("dayIndex")))
        )

        _add_unique_point(
            seen,
            points,
            _first_non_empty(
                day.get("destination"),
                day.get("city"),
                day.get("location"),
                day.get("area"),
                day.get("neighborhood"),
                day.get("base"),
            ),
            "day_destination",
            day_num,
        )

        activities = day.get("activities", []) or []
        if not isinstance(activities, list):
            activities = []

        for act in activities:
            if isinstance(act, str):
                _add_unique_point(seen, points, act, "activity", day_num)
                continue

            if not isinstance(act, dict):
                continue
            location = _first_non_empty(
                act.get("location"),
                act.get("place"),
                act.get("venue"),
                act.get("address"),
                act.get("destination"),
                act.get("city"),
                act.get("activity"),
                act.get("name"),
                act.get("title"),
            )
            _add_unique_point(seen, points, location, "activity", day_num)

        for key_name in ["places_to_visit", "highlights", "landmarks", "points_of_interest"]:
            collection = day.get(key_name, []) or []
            if not isinstance(collection, list):
                continue
            for item in collection:
                if isinstance(item, str):
                    _add_unique_point(seen, points, item, "activity", day_num)
                    continue
                if isinstance(item, dict):
                    _add_unique_point(
                        seen,
                        points,
                        _first_non_empty(
                            item.get("location"),
                            item.get("place"),
                            item.get("name"),
                            item.get("title"),
                            item.get("activity"),
                        ),
                        "activity",
                        day_num,
                    )

        restaurants = day.get("restaurants", []) or []
        if not isinstance(restaurants, list):
            restaurants = []

        for restaurant in restaurants:
            if isinstance(restaurant, str):
                _add_unique_point(seen, points, restaurant, "restaurant", day_num)
                continue

            if not isinstance(restaurant, dict):
                continue
            rest_name = _first_non_empty(restaurant.get("name"), restaurant.get("title"))
            rest_address = _first_non_empty(
                restaurant.get("address"),
                restaurant.get("location"),
                restaurant.get("vicinity"),
            )
            label = f"{rest_name} {rest_address}".strip() if rest_name and rest_address else (rest_name or rest_address)
            _add_unique_point(seen, points, label, "restaurant", day_num)

        attractions = day.get("attractions", []) or []
        if not isinstance(attractions, list):
            attractions = []

        for attraction in attractions:
            if isinstance(attraction, str):
                _add_unique_point(seen, points, attraction, "attraction", day_num)
                continue

            if not isinstance(attraction, dict):
                continue
            attr_name = _first_non_empty(attraction.get("name"), attraction.get("title"))
            attr_address = _first_non_empty(
                attraction.get("address"),
                attraction.get("location"),
                attraction.get("vicinity"),
            )
            label = f"{attr_name} {attr_address}".strip() if attr_name and attr_address else (attr_name or attr_address)
            _add_unique_point(seen, points, label, "attraction", day_num)

    return points


@router.get("/trip/{trip_id}/locations", response_model=TripMapResponse)
async def get_trip_map_locations(
    trip_id: str,
    current_user=Depends(get_current_user),
):
    """Return map-ready locations extracted from trip and latest itinerary."""
    trip = await _get_trip_with_access(trip_id, current_user)

    itinerary = await Itinerary.find({"trip_id": trip_id}).sort("-version").first_or_none()
    raw_locations = _collect_trip_locations(trip, itinerary)

    locations: List[TripMapLocation] = []
    has_coordinates = False

    unique_names = list(dict.fromkeys(name for name, _, _ in raw_locations))
    geocode_cache: Dict[str, tuple[float | None, float | None]] = {}

    semaphore = asyncio.Semaphore(6)

    async def _geocode_name(name: str) -> tuple[str, float | None, float | None]:
        async with semaphore:
            latitude, longitude = await _geocode_with_fallback(name)
            return name, latitude, longitude

    geocode_results = await asyncio.gather(*[_geocode_name(name) for name in unique_names])
    for name, latitude, longitude in geocode_results:
        geocode_cache[name] = (latitude, longitude)

    for name, kind, day in raw_locations:
        latitude, longitude = geocode_cache.get(name, (None, None))

        if latitude is not None and longitude is not None:
            has_coordinates = True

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
