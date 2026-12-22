"""
External API router - Provides access to external services
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query, Request
from pydantic import BaseModel, Field, StringConstraints
from typing import Annotated, List, Literal, Optional
import logging
import re
import httpx
import asyncio

from backend.services.external_api_service import google_maps, weather_service
from backend.services import osm_tools
from backend.dependencies.auth import get_current_user
from backend.models.user import User
from backend.models.image_cache import ImageCache
from backend.utils.rate_limiter import limiter, get_user_identifier
from backend.utils.config import config

# Wikimedia throttles anonymous/generic clients; identify the app and keep bursts small.
_WIKIMEDIA_UA = f"WandrAI/1.0 ({config.FRONTEND_URL}) httpx"
_WIKIMEDIA_SLOTS = asyncio.Semaphore(3)

logger = logging.getLogger(__name__)

router = APIRouter()
external_rate_limit = limiter.shared_limit(
    "20/minute", scope="external_provider", key_func=get_user_identifier
)

Location = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
SearchTerm = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
TravelMode = Literal["driving", "walking", "transit", "bicycling"]
ISODate = Annotated[str, StringConstraints(pattern=r"^\d{4}-\d{2}-\d{2}$")]


# Request/Response Models
class DistanceMatrixRequest(BaseModel):
    """Request for distance matrix calculation"""
    origins: List[Location] = Field(..., min_length=1, max_length=10)
    destinations: List[Location] = Field(..., min_length=1, max_length=10)
    mode: TravelMode = "driving"
    # The trip's destination, so "Hawa Mahal" is looked up in Jaipur rather than anywhere.
    context: Optional[Location] = None


class DirectionsRequest(BaseModel):
    """Request for directions"""
    origin: Location
    destination: Location
    waypoints: Optional[List[Location]] = Field(default=None, max_length=10)
    mode: TravelMode = "driving"


class PlaceSearchRequest(BaseModel):
    """Request for place search"""
    query: SearchTerm
    location: Optional[Location] = None  # "lat,lng"
    radius: int = Field(default=5000, ge=1, le=50000)
    place_type: Optional[SearchTerm] = None  # restaurant, tourist_attraction, etc.


class WeatherRequest(BaseModel):
    """Request for weather information"""
    location: Location


@router.post("/maps/distance-matrix")
@external_rate_limit
async def calculate_distance_matrix(
    request: Request,
    payload: DistanceMatrixRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Calculate distances and travel times between multiple locations.
    
    Useful for optimizing multi-destination itineraries.
    """
    logger.info(f"[DISTANCE_MATRIX] Request from {current_user.email}: {len(payload.origins)} origins to {len(payload.destinations)} destinations")
    try:
        logger.debug(f"[DISTANCE_MATRIX] Mode: {payload.mode}")
        result = await google_maps.get_distance_matrix(
            origins=payload.origins,
            destinations=payload.destinations,
            mode=payload.mode
        )
        if result.get("status") not in (None, "OK"):
            raise ValueError(f"Google distance matrix status {result.get('status')}")
        logger.info(f"[DISTANCE_MATRIX] OK Successfully calculated distances")
        return result
    except Exception as e:
        logger.info("[DISTANCE_MATRIX] Google unavailable (%s); using OpenStreetMap", type(e).__name__)
    try:
        from backend.routers.maps import _geocode_with_fallback

        async def geocode(name: str):
            return await _geocode_with_fallback(name, context=payload.context or "")

        return await osm_tools.distance_matrix(list(payload.origins), list(payload.destinations), payload.mode, geocode)
    except Exception as e:
        logger.error("[DISTANCE_MATRIX] OpenStreetMap failure: %r", e)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to calculate distances right now"
        )


@router.post("/maps/directions")
@external_rate_limit
async def get_directions(
    request: Request,
    payload: DirectionsRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Get detailed directions between locations with optional waypoints.
    
    Returns step-by-step navigation instructions.
    """
    logger.info(f"[DIRECTIONS] Request from {current_user.email}: {payload.origin} → {payload.destination}")
    if payload.waypoints:
        logger.debug(f"[DIRECTIONS] Waypoints: {len(payload.waypoints)} stops")
    try:
        result = await google_maps.get_directions(
            origin=payload.origin,
            destination=payload.destination,
            waypoints=payload.waypoints,
            mode=payload.mode
        )
        logger.info(f"[DIRECTIONS] OK Successfully retrieved directions")
        return result
    except Exception as e:
        logger.error("[DIRECTIONS] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to get directions right now"
        )


@router.get("/maps/geocode")
@external_rate_limit
async def geocode_address(
    request: Request,
    address: Location,
    current_user: User = Depends(get_current_user)
):
    """
    Convert an address to geographic coordinates (latitude/longitude).
    """
    logger.info(f"[GEOCODE] Request from {current_user.email}: '{address}'")
    try:
        result = await google_maps.geocode_address(address)
        logger.info(f"[GEOCODE] OK Successfully geocoded address")
        return result
    except Exception as e:
        logger.error("[GEOCODE] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to geocode address right now"
        )


@router.get("/maps/reverse-geocode")
@external_rate_limit
async def reverse_geocode(
    request: Request,
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    current_user: User = Depends(get_current_user)
):
    """
    Convert coordinates to an address.
    """
    logger.info(f"[REVERSE_GEOCODE] Request from {current_user.email}: ({lat}, {lng})")
    try:
        result = await google_maps.reverse_geocode(lat, lng)
        logger.info(f"[REVERSE_GEOCODE] OK Successfully converted coordinates to address")
        return result
    except Exception as e:
        logger.error("[REVERSE_GEOCODE] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to reverse geocode right now"
        )


@router.post("/places/search")
@external_rate_limit
async def search_places(
    request: Request,
    payload: PlaceSearchRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Search for places like restaurants, attractions, hotels, etc.
    
    - **query**: What to search for (e.g., "Italian restaurants")
    - **location**: Optional lat,lng to search near
    - **radius**: Search radius in meters (default 5000)
    - **place_type**: Optional type filter (restaurant, tourist_attraction, etc.)
    """
    logger.info(f"[SEARCH_PLACES] Request from {current_user.email}: '{payload.query}'")
    logger.debug(f"[SEARCH_PLACES] Radius: {payload.radius}m, Type: {payload.place_type}")
    try:
        result = await google_maps.search_places(
            query=payload.query,
            location=payload.location,
            radius=payload.radius,
            place_type=payload.place_type
        )
        if result.get("status") not in (None, "OK", "ZERO_RESULTS"):
            raise ValueError(f"Google places status {result.get('status')}")
        logger.info(f"[SEARCH_PLACES] ✓ Successfully searched places")
        return result
    except Exception as e:
        logger.info("[SEARCH_PLACES] Google unavailable (%s); using OpenStreetMap", type(e).__name__)
    try:
        from backend.routers.maps import _geocode_with_fallback, nominatim_search

        # `location` is the trip destination as a name (the app never sends coordinates here).
        near = payload.location if payload.location and not re.match(r"^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$", payload.location) else None
        return await osm_tools.search_places(payload.query, near, _geocode_with_fallback, nominatim_search, payload.radius)
    except Exception as e:
        logger.error("[SEARCH_PLACES] OpenStreetMap failure: %r", e)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to search places right now"
        )


@router.get("/places/{place_id}")
@external_rate_limit
async def get_place_details(
    request: Request,
    place_id: SearchTerm,
    current_user: User = Depends(get_current_user)
):
    """
    Get detailed information about a specific place.
    
    Includes photos, reviews, opening hours, contact info, etc.
    """
    logger.info(f"[PLACE_DETAILS] Request from {current_user.email}: Place ID '{place_id}'")
    try:
        result = await google_maps.get_place_details(place_id)
        logger.info(f"[PLACE_DETAILS] ✓ Successfully retrieved place details")
        return result
    except Exception as e:
        logger.error("[PLACE_DETAILS] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to get place details right now"
        )


@router.post("/weather/current")
@external_rate_limit
async def get_current_weather(
    request: Request,
    payload: WeatherRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Get current weather for a location.
    
    - **location**: City name or coordinates
    """
    logger.info(f"[CURRENT_WEATHER] Request from {current_user.email}: '{payload.location}'")
    try:
        result = await weather_service.get_current_weather(payload.location)
        logger.info(f"[CURRENT_WEATHER] ✓ Successfully retrieved weather data")
        return result
    except Exception as e:
        logger.error("[CURRENT_WEATHER] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to get weather right now"
        )


@router.post("/weather/forecast")
@external_rate_limit
async def get_weather_forecast(
    request: Request,
    payload: WeatherRequest,
    days: int = Query(default=5, ge=1, le=5),
    current_user: User = Depends(get_current_user)
):
    """
    Get weather forecast for a location.
    
    - **location**: City name or coordinates
    - **days**: Number of days to forecast (max 5)
    """
    logger.info(f"[WEATHER_FORECAST] Request from {current_user.email}: '{payload.location}' for {days} days")
    try:
        result = await weather_service.get_forecast(payload.location, days)
        logger.info(f"[WEATHER_FORECAST] ✓ Successfully retrieved forecast")
        return result
    except Exception as e:
        logger.error("[WEATHER_FORECAST] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to get forecast right now"
        )


_GENERIC_VERBS = {
    "visit", "explore", "discover", "see", "sightseeing", "tour", "go", "trip", "travel",
    "eat", "lunch", "dinner", "breakfast", "meal", "food", "dine", "drink", "try", "taste",
    "buy", "shop", "shopping", "get", "purchase", "find", "enjoy",
    "relax", "rest", "sleep", "stay", "chill", "unwind", "checkin", "checkout", "check"
}

def _normalise_image_query(q: str) -> str:
    """Lowercase, strip special chars, collapse whitespace."""
    q = q.lower().strip()
    q = re.sub(r"[^a-z0-9 ]", " ", q)
    return re.sub(r"\s+", " ", q).strip()

def _clean_travel_query(q: str) -> str:
    """Remove generic travel verbs/words for cleaner image queries."""
    normalised = _normalise_image_query(q)
    words = normalised.split()
    cleaned_words = [w for w in words if w not in _GENERIC_VERBS]
    if not cleaned_words:
        return normalised
    return " ".join(cleaned_words)


_PLACE_FILLER = {
    "the", "and", "of", "at", "in", "to", "for", "with", "visit", "tour", "walk", "lunch", "dinner",
    "breakfast", "explore", "trip", "day", "old", "new", "city", "local", "market", "street", "road",
    "temple", "fort", "palace", "museum", "park", "lake", "beach", "garden", "gardens", "restaurant",
    "cafe", "hotel", "zoo", "national", "ride", "evening", "morning", "afternoon", "night",
}


def _words(text: str | None) -> list[str]:
    return [w for w in re.findall(r"[a-z0-9]+", (text or "").lower()) if len(w) > 2]


def _distinct_place_words(place: str, near: str) -> set[str]:
    """Words that name this stop rather than its city or its kind, e.g. 'amber' in 'Amber Fort'.

    When a stop is only a kind plus the city ("Jaipur Zoo"), the kind word stays, so the
    article title has to say "zoo" too.
    """
    place_set = _words(place)
    city = set(_words(near))
    distinct = {w for w in place_set if w not in city and w not in _PLACE_FILLER}
    return distinct or {w for w in place_set if w not in city} or set(place_set)


def _names_place(title: str, place_words: set[str]) -> bool:
    return bool(place_words & set(_words(title)))


@router.get("/image")
# Own bucket: one itinerary page shows dozens of images and most are served from the cache.
@limiter.limit("120/minute", key_func=get_user_identifier)
async def get_image(
    request: Request,
    q: str = Query(..., min_length=1, max_length=200, description="Search query, e.g. 'Charminar Hyderabad'"),
    place: Optional[str] = Query(None, max_length=200, description="The stop's own name; photos must be of it"),
    near: Optional[str] = Query(None, max_length=200, description="The trip destination the stop is in"),
    current_user=Depends(get_current_user),
):
    """
    Return a cached image URL for the given search query.

    Flow:
    1. Normalise and clean the query (removes generic verbs).
    2. Check `image_cache` collection in MongoDB.
    3. If valid cache hit → return immediately.
    4. Lead photo of the best-matching Wikipedia article, then Wikimedia Commons, then just the destination word.
    5. Nothing found → url None (not cached, so a later view retries).
    6. Persist the resolved URL in MongoDB (7-day TTL) and return it.
    """
    normalised = _normalise_image_query(q)
    cleaned = _clean_travel_query(q)
    if not normalised:
        raise HTTPException(status_code=400, detail="Query must not be empty")

    # A stop's photo has to show that stop: "Jaipur Zoo" must not borrow the Jaipur article's
    # Hawa Mahal photo. Keyed apart from destination photos (and from older, looser matches).
    place_words = _distinct_place_words(place, near or "") if place else set()
    if place:
        normalised = f"place:{normalised}"

    # ── 1. Cache lookup ──────────────────────────────────────────────────────
    cached = await ImageCache.find_one({"query": normalised})
    if cached and not cached.is_expired():
        logger.debug(f"[IMAGE_CACHE] HIT for '{normalised}'")
        return {"url": cached.image_url, "cached": True}

    resolved_url: str | None = None

    # ── 3. Try Wikimedia Commons (Secondary Fallback) ────────────────────────
    async def _search_wikimedia(search_term: str) -> str | None:
        try:
            async with _WIKIMEDIA_SLOTS, httpx.AsyncClient(timeout=6.0, headers={"User-Agent": _WIKIMEDIA_UA}) as client:
                resp = await client.get(
                    "https://commons.wikimedia.org/w/api.php",
                    params={
                        "action": "query",
                        "generator": "search",
                        "gsrnamespace": "6",
                        "gsrsearch": search_term,
                        "gsrlimit": "5",
                        "prop": "imageinfo",
                        "iiprop": "url|size",
                        "iiurlwidth": "800",
                        "format": "json",
                        "origin": "*",
                    },
                )
                resp.raise_for_status()
                pages = (resp.json().get("query") or {}).get("pages") or {}
                for page in pages.values():
                    if place_words and not _names_place(page.get("title", ""), place_words):
                        continue
                    info_list = (page.get("imageinfo") or [])
                    if not info_list: continue
                    thumb = info_list[0].get("thumburl") or info_list[0].get("url")
                    if thumb and not thumb.lower().endswith((".svg", ".ogg", ".webm", ".ogv", ".pdf")):
                        return thumb
        except Exception as exc:
            logger.warning(f"[IMAGE_CACHE] Wikimedia failed for '{search_term}': {exc}")
        return None

    async def _search_wikipedia(search_term: str) -> str | None:
        """Lead photo of the best-matching Wikipedia article: "lisbon" -> the city, "pena palace" -> the palace."""
        try:
            async with _WIKIMEDIA_SLOTS, httpx.AsyncClient(timeout=6.0, headers={"User-Agent": _WIKIMEDIA_UA}) as client:
                resp = await client.get(
                    "https://en.wikipedia.org/w/api.php",
                    params={"action": "query", "generator": "search", "gsrsearch": search_term,
                            "gsrlimit": "5" if place_words else "1",
                            "prop": "pageimages", "piprop": "thumbnail", "pithumbsize": "1200", "format": "json"},
                )
                resp.raise_for_status()
                pages = sorted(((resp.json().get("query") or {}).get("pages") or {}).values(), key=lambda pg: pg.get("index", 0))
                for page in pages:
                    if place_words and not _names_place(page.get("title", ""), place_words):
                        continue  # the city's article, not the stop's
                    src = (page.get("thumbnail") or {}).get("source")
                    if src and ".svg" not in src.lower():  # maps, flags and logos are SVGs
                        return src
        except Exception as exc:
            logger.warning(f"[IMAGE_CACHE] Wikipedia failed for '{search_term}': {exc}")
        return None

    resolved_url = await _search_wikipedia(cleaned) or await _search_wikimedia(cleaned)

    # If everything failed, try just the destination word in Wikimedia. Not for a stop: the
    # city's photo on every unmatched stop is what made the plan's pictures repeat.
    if not resolved_url and not place:
        terms = cleaned.split()
        if len(terms) > 1:
            fallback_q = terms[-1]
            logger.debug(f"[IMAGE_CACHE] Retrying Wikimedia with fallback '{fallback_q}'")
            resolved_url = await _search_wikimedia(fallback_q)

    if not resolved_url:
        # Not cached, so the next view retries; the client shows a neutral placeholder.
        return {"url": None, "cached": False}

    # ── 5. Persist in MongoDB (upsert) ───────────────────────────────────────
    from datetime import datetime, timedelta
    try:
        if cached:
            cached.image_url = resolved_url
            cached.created_at = datetime.utcnow()
            cached.expires_at = datetime.utcnow() + timedelta(days=7)
            await cached.save()
        else:
            await ImageCache(query=normalised, image_url=resolved_url).insert()
        logger.info(f"[IMAGE_CACHE] STORED '{normalised}'")
    except Exception as exc:
        logger.warning(f"[IMAGE_CACHE] Could not persist cache entry: {exc}")

    return {"url": resolved_url, "cached": False}
