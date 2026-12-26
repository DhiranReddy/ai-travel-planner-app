"""Maps router for trip-focused geolocation endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from bson import ObjectId
from bson.errors import InvalidId
from typing import Dict, List, Tuple
from urllib.parse import quote_plus
import httpx
import math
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
            "user_id": user_id,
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

# Generic words that Nominatim will never resolve to a specific place.
_GENERIC_ACTIVITY_WORDS = {
    "explore", "visit", "enjoy", "discover", "check", "walk", "tour",
    "lunch", "dinner", "breakfast", "morning", "afternoon", "evening",
    "local", "nearby", "area", "city", "town", "place", "spot", "market",
    "depart", "arrive", "hotel", "accommodation", "leisure", "activity",
    "sightseeing", "rest", "relax", "eat", "at", "the", "a", "an", "and", "in", "of"
}

_POSTCODE = re.compile(r"\b\d{4,5}(?:-\d{3,4})?\b\s*")
_STREET = re.compile(r"\s(?:R\.|Rua|Av\.|Avenida|Praça|Largo|Calle|Via|Rue|Street|St\.|Road|Rd\.)\s")
# ponytail: per-process cache (real misses included, failed lookups not); move to Mongo if several API instances run.
_GEOCODE_CACHE: Dict[tuple[str, str], tuple[float | None, float | None]] = {}
_NOMINATIM_LOCK = asyncio.Lock()
_nominatim_last = 0.0
_photon_down_until = 0.0  # Photon refuses connections from some cloud hosts; stop asking for a while
_google_disabled_reason: str | None = None
_MAP_RESPONSE_BUDGET_S = 8.0
_BACKGROUND_GEOCODES: set[asyncio.Task] = set()  # strong refs so pending lookups aren't GC'd


async def _photon_search(params: dict) -> list | None:
    """The same lookup on Photon (komoot's free OpenStreetMap geocoder), in Nominatim's row shape."""
    global _photon_down_until
    if asyncio.get_running_loop().time() < _photon_down_until:
        return None
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(
                "https://photon.komoot.io/api/",
                params={"q": params.get("q", ""), "limit": int(params.get("limit") or 1), "lang": "en"},
                headers={"User-Agent": "WandrAI-Travel-Planner/1.0"},
            )
        response.raise_for_status()
        rows = []
        for feature in response.json().get("features") or []:
            lon, lat = (feature.get("geometry") or {}).get("coordinates") or (None, None)
            p = feature.get("properties") or {}
            if lat is None or lon is None:
                continue
            street = " ".join(filter(None, [p.get("housenumber"), p.get("street")]))
            rows.append({
                "lat": str(lat), "lon": str(lon), "name": p.get("name") or "",
                "display_name": ", ".join(filter(None, [p.get("name"), street, p.get("city"), p.get("state"), p.get("country")])),
                "address": {"country_code": (p.get("countrycode") or "").lower(), "city": p.get("city"), "state": p.get("state")},
                "extratags": {},
            })
        return rows
    except Exception as exc:
        if isinstance(exc, httpx.TransportError):  # unreachable from this host: skip it for 10 minutes
            _photon_down_until = asyncio.get_running_loop().time() + 600
        logger.warning(f"[MAPS_GEOCODE] Photon failed for '{params.get('q')}': {exc}")
        return None


async def nominatim_search(params: dict) -> list | None:
    """One OpenStreetMap /search call, spaced >= 1s apart process-wide (their usage policy).

    Nominatim first (it rate-limits shared cloud hosts now and then); when it finds nothing
    or fails, Photon is asked. Returns the result list, or None when the lookup itself failed.
    """
    global _nominatim_last
    async with _NOMINATIM_LOCK:
        loop = asyncio.get_running_loop()
        wait = 1.0 - (loop.time() - _nominatim_last)
        if wait > 0:
            await asyncio.sleep(wait)
        rows: list | None = None
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(
                    "https://nominatim.openstreetmap.org/search",
                    params={"accept-language": "en", **params},
                    headers={"User-Agent": "WandrAI-Travel-Planner/1.0"},
                )
            response.raise_for_status()
            rows = response.json() or []
        except Exception as exc:
            logger.warning(f"[MAPS_GEOCODE] Nominatim failed for '{params.get('q')}': {exc}")
        finally:
            _nominatim_last = loop.time()
        if rows:
            return rows
        # No match ("Attukal Waterfalls"), or Nominatim refused: Photon is fuzzier and separate.
        photon = await _photon_search(params)
        return photon if photon is not None else rows


async def _nominatim(query: str) -> tuple[float | None, float | None] | None:
    """Geocode one query. (None, None) when the place isn't found, None when the lookup failed."""
    rows = await nominatim_search({"q": query, "format": "json", "limit": 1})
    if rows is None:
        return None
    first = rows[0] if rows else None
    if first and first.get("lat") and first.get("lon"):
        return float(first["lat"]), float(first["lon"])
    return None, None


async def _geocode_with_fallback(
    name: str, context: str = ""
) -> tuple[float | None, float | None]:
    """Try Google geocoding first, then fall back to OpenStreetMap Nominatim.

    When *context* (e.g. the trip destination city) is provided and the bare
    *name* query fails, a second attempt is made with *name + context* appended
    so that generic place names like 'Charminar' resolve to 'Charminar Hyderabad'.
    Results, misses included, are cached for the life of the process.
    """
    global _google_disabled_reason
    key = (name, context)
    if key in _GEOCODE_CACHE:
        return _GEOCODE_CACHE[key]

    # Clean the name of generic verbs like "Explore Charminar" -> "Charminar"
    words = name.split()
    cleaned_name = " ".join([w for w in words if w.lower() not in _GENERIC_ACTIVITY_WORDS]) or name

    candidates = []
    if context and context.lower() not in cleaned_name.lower():
        candidates.append(f"{cleaned_name} {context}")
    candidates.append(cleaned_name)
    candidates.append(name)
    if context and context.lower() not in name.lower():
        candidates.append(f"{name} {context}")
    candidates = list(dict.fromkeys(candidates))

    result: tuple[float | None, float | None] = (None, None)
    lookup_failed = False  # a timeout or outage, as opposed to "no such place": don't cache it
    if not _google_disabled_reason:
        for query in candidates:
            try:
                geo_payload = await google_maps.geocode_address(query)
            except ValueError as exc:
                # The service raises ValueError for a missing, denied or over-quota key.
                _google_disabled_reason = str(exc)
                logger.warning(f"[MAPS_GEOCODE] Google geocoding unavailable ({exc}); using OpenStreetMap only")
                break
            except Exception as exc:
                logger.warning(f"[MAPS_GEOCODE] Google geocode failed for '{query}': {exc}")
                lookup_failed = True
                break
            api_status = geo_payload.get("status", "OK")
            if api_status not in ("OK", "ZERO_RESULTS"):
                # e.g. REQUEST_DENIED for an invalid key: say so once, then stop paying for retries.
                _google_disabled_reason = f"{api_status}: {geo_payload.get('error_message', '')}"
                logger.warning(f"[MAPS_GEOCODE] Google geocoding unavailable ({_google_disabled_reason}); using OpenStreetMap only")
                break
            first = (geo_payload.get("results") or [None])[0]
            coords = (first or {}).get("geometry", {}).get("location") or {}
            if coords.get("lat") is not None and coords.get("lng") is not None:
                result = (coords["lat"], coords["lng"])
                break

    if result == (None, None):
        # Nominatim is strict about load: at most two tries per place.
        # "Café X Rua Y 12, 4050-178 Porto" -> drop the postcode, then try "Café X, Porto".
        without_postcode = _POSTCODE.sub("", name).replace(" ,", ",").strip(", ")
        head = name.split(",")[0]
        street = _STREET.search(f" {head} ")
        venue = head[: street.start()].strip() if street and street.start() > 0 else head
        city = context or (_POSTCODE.sub("", name.split(",")[-2]).strip() if name.count(",") >= 2 else "")
        # With a trip city, ask for "venue, city" first: a bare name like "Taberna da Rua das Flores"
        # otherwise matches a street of the same name on another continent.
        ordered = [f"{venue}, {city}", without_postcode] if city else [without_postcode, venue]
        for query in list(dict.fromkeys(ordered))[:2]:
            found = await _nominatim(query)
            if found is None:
                lookup_failed = True
                continue
            result = found
            if result != (None, None):
                break

    if result != (None, None) or not lookup_failed:
        if len(_GEOCODE_CACHE) < 5000:
            _GEOCODE_CACHE[key] = result
    return result



# A pin further than this from every trip destination is almost certainly a namesake elsewhere.
_MAX_PIN_DISTANCE_KM = 250


def _distance_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def _is_geocodable(label: str) -> bool:
    """Return False for labels that are too generic to geocode usefully."""
    if not label or len(label) < 4:
        return False
    words = {w.lower() for w in label.split()}
    # If ALL words are generic, skip it.
    meaningful = words - _GENERIC_ACTIVITY_WORDS
    return len(meaningful) > 0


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
    """Return map-ready locations extracted from trip and latest itinerary.

    Places that cannot be geocoded are returned without coordinates rather
    than with invented ones, so the map never shows a guessed pin as real.
    """
    trip = await _get_trip_with_access(trip_id, current_user)

    # Primary destination used as geocoding context for activity names.
    primary_dest = (trip.destinations or [])[0] if (trip.destinations or []) else ""

    itinerary = await Itinerary.find({"trip_id": trip_id}).sort("-version").first_or_none()
    raw_locations = _collect_trip_locations(trip, itinerary)

    locations: List[TripMapLocation] = []
    has_coordinates = False

    unique_names = list(dict.fromkeys(name for name, _, _ in raw_locations))
    geocode_cache: Dict[str, tuple[float | None, float | None]] = {}

    semaphore = asyncio.Semaphore(4)  # Google lookups run in parallel; Nominatim serialises itself

    async def _geocode_name(name: str) -> tuple[str, float | None, float | None]:
        async with semaphore:
            # Destinations geocode by themselves; activities get city context appended.
            is_destination = any(name == d for d in (trip.destinations or []))
            ctx = "" if is_destination else primary_dest

            if not _is_geocodable(name):
                return name, None, None

            lat, lng = await _geocode_with_fallback(name, context=ctx)
            return name, lat, lng

    # Answer within a few seconds; slow lookups (Nominatim is paced at 1/s) keep running
    # in the background and land in _GEOCODE_CACHE, so the next load shows those pins too.
    tasks = [asyncio.create_task(_geocode_name(name)) for name in unique_names]
    done, pending = await asyncio.wait(tasks, timeout=_MAP_RESPONSE_BUDGET_S) if tasks else (set(), set())
    _BACKGROUND_GEOCODES.update(pending)
    for task in pending:
        task.add_done_callback(_BACKGROUND_GEOCODES.discard)
    for task in done:
        name, latitude, longitude = task.result()
        geocode_cache[name] = (latitude, longitude)

    anchors = [
        geocode_cache[d] for d in (trip.destinations or [])
        if geocode_cache.get(d, (None, None))[0] is not None
    ]

    for name, kind, day in raw_locations:
        latitude, longitude = geocode_cache.get(name, (None, None))
        if (
            anchors and kind != "destination" and latitude is not None and longitude is not None
            and min(_distance_km((latitude, longitude), a) for a in anchors) > _MAX_PIN_DISTANCE_KM
        ):
            logger.info(f"[TRIP_MAP_LOCATIONS] dropping '{name}': geocoded too far from the trip destinations")
            latitude, longitude = None, None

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

    pinned = [loc for loc in locations if loc.latitude is not None]
    unresolved = [loc for loc in locations if loc.latitude is None]

    logger.info(
        f"[TRIP_MAP_LOCATIONS] trip={trip_id} total={len(locations)} "
        f"pinned={len(pinned)} unresolved={len(unresolved)}"
    )

    return TripMapResponse(
        trip_id=trip_id,
        trip_name=trip.name,
        has_coordinates=has_coordinates,
        locations=locations,
        pending=bool(pending),
    )
