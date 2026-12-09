"""
External API router - Provides access to external services
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query, Request
from pydantic import BaseModel, Field, StringConstraints
from typing import Annotated, List, Literal, Optional
from datetime import date
import logging
import re
import httpx
import urllib.parse

from backend.services.external_api_service import google_maps, weather_service, pricing_service
from backend.dependencies.auth import get_current_user
from backend.models.user import User
from backend.models.image_cache import ImageCache
from backend.utils.rate_limiter import limiter, get_user_identifier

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


class FlightEstimateRequest(BaseModel):
    """Request for flight cost estimate"""
    origin: Location
    destination: Location
    date: ISODate
    passengers: int = Field(default=1, ge=1, le=9)


class HotelEstimateRequest(BaseModel):
    """Request for hotel cost estimate"""
    location: Location
    check_in: ISODate
    check_out: ISODate
    rooms: int = Field(default=1, ge=1, le=10)


class CarRentalEstimateRequest(BaseModel):
    """Request for car rental cost estimate"""
    location: Location
    pickup_date: ISODate
    dropoff_date: ISODate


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
        logger.info(f"[DISTANCE_MATRIX] OK Successfully calculated distances")
        return result
    except Exception as e:
        logger.error("[DISTANCE_MATRIX] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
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
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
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
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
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
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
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
        logger.info(f"[SEARCH_PLACES] ✓ Successfully searched places")
        return result
    except Exception as e:
        logger.error("[SEARCH_PLACES] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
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
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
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
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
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
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to get forecast right now"
        )


@router.post("/pricing/flight-estimate")
@external_rate_limit
async def estimate_flight_cost(
    request: Request,
    payload: FlightEstimateRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Get estimated flight costs (mock implementation).
    
    Note: This is a mock API. Integrate real flight APIs for production.
    """
    logger.info(f"[FLIGHT_ESTIMATE] Request from {current_user.email}: {payload.origin} → {payload.destination}")
    logger.debug(f"[FLIGHT_ESTIMATE] Date: {payload.date}, Passengers: {payload.passengers}")
    try:
        result = await pricing_service.estimate_flight_cost(
            origin=payload.origin,
            destination=payload.destination,
            date=payload.date,
            passengers=payload.passengers
        )
        logger.info(f"[FLIGHT_ESTIMATE] ✓ Successfully estimated flight cost")
        return result
    except Exception as e:
        logger.error("[FLIGHT_ESTIMATE] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to estimate flight cost right now"
        )


@router.post("/pricing/hotel-estimate")
@external_rate_limit
async def estimate_hotel_cost(
    request: Request,
    payload: HotelEstimateRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Get estimated hotel costs (mock implementation).
    
    Note: This is a mock API. Integrate real hotel APIs for production.
    """
    logger.info(f"[HOTEL_ESTIMATE] Request from {current_user.email}: '{payload.location}'")
    logger.debug(f"[HOTEL_ESTIMATE] Check-in: {payload.check_in}, Check-out: {payload.check_out}, Rooms: {payload.rooms}")
    try:
        result = await pricing_service.estimate_hotel_cost(
            location=payload.location,
            check_in=payload.check_in,
            check_out=payload.check_out,
            rooms=payload.rooms
        )
        logger.info(f"[HOTEL_ESTIMATE] ✓ Successfully estimated hotel cost")
        return result
    except Exception as e:
        logger.error("[HOTEL_ESTIMATE] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to estimate hotel cost right now"
        )


@router.post("/pricing/car-rental-estimate")
@external_rate_limit
async def estimate_car_rental_cost(
    request: Request,
    payload: CarRentalEstimateRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Get estimated car rental costs (mock implementation).
    
    Note: This is a mock API. Integrate real car rental APIs for production.
    """
    logger.info(f"[CAR_RENTAL_ESTIMATE] Request from {current_user.email}: '{payload.location}'")
    logger.debug(f"[CAR_RENTAL_ESTIMATE] Pickup: {payload.pickup_date}, Dropoff: {payload.dropoff_date}")
    try:
        result = await pricing_service.estimate_car_rental_cost(
            location=payload.location,
            pickup_date=payload.pickup_date,
            dropoff_date=payload.dropoff_date
        )
        logger.info(f"[CAR_RENTAL_ESTIMATE] ✓ Successfully estimated car rental cost")
        return result
    except Exception as e:
        logger.error("[CAR_RENTAL_ESTIMATE] Provider failure: %s", type(e).__name__)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to estimate car rental cost right now"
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


@router.get("/image")
@external_rate_limit
async def get_image(
    request: Request,
    q: str = Query(..., min_length=1, max_length=200, description="Search query, e.g. 'Charminar Hyderabad'"),
    current_user=Depends(get_current_user),
):
    """
    Return a cached image URL for the given search query.

    Flow:
    1. Normalise and clean the query (removes generic verbs).
    2. Check `image_cache` collection in MongoDB.
    3. If valid cache hit → return immediately.
    4. Try DuckDuckGo Image Search (free, relevant, high-quality travel photos).
    5. On failure, fall back to Wikimedia Commons search.
    6. On failure, fall back to a Picsum Photos URL (deterministic fallback).
    7. Persist the resolved URL in MongoDB (7-day TTL) and return it.
    """
    normalised = _normalise_image_query(q)
    cleaned = _clean_travel_query(q)
    if not normalised:
        raise HTTPException(status_code=400, detail="Query must not be empty")

    # ── 1. Cache lookup ──────────────────────────────────────────────────────
    cached = await ImageCache.find_one({"query": normalised})
    if cached and not cached.is_expired():
        logger.debug(f"[IMAGE_CACHE] HIT for '{normalised}'")
        return {"url": cached.image_url, "cached": True}

    resolved_url: str | None = None

    # ── 2. Try DuckDuckGo Image Search (stunning, relevant photos) ───────────
    async def _search_duckduckgo(search_term: str) -> str | None:
        try:
            headers = {
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36"
            }
            # Step 1: Get vqd search token
            token_url = f"https://duckduckgo.com/?q={urllib.parse.quote(search_term)}&iax=images&ia=images"
            async with httpx.AsyncClient(timeout=6.0, follow_redirects=True) as client:
                r = await client.get(token_url, headers=headers)
                m = re.search(r"vqd=([0-9-]+)", r.text)
                if not m:
                    m = re.search(r'vqd=["\']([^"\']+)["\']', r.text)
                if not m:
                    return None
                vqd = m.group(1)

                # Step 2: Query JSON API
                api_url = "https://duckduckgo.com/i.js"
                params = {
                    "l": "us-en",
                    "o": "json",
                    "q": search_term,
                    "vqd": vqd,
                    "f": ",,,",
                    "p": "1"
                }
                r2 = await client.get(api_url, params=params, headers=headers)
                if r2.status_code == 200:
                    data = r2.json()
                    results = data.get("results", [])
                    # Find first valid image link
                    for res in results:
                        img_url = res.get("image")
                        if img_url and img_url.lower().startswith("http") and not img_url.lower().endswith((".svg", ".pdf", ".gif")):
                            return img_url
        except Exception as exc:
            logger.warning(f"[IMAGE_CACHE] DuckDuckGo failed for '{search_term}': {exc}")
        return None

    # Try searching with the cleaned query
    resolved_url = await _search_duckduckgo(cleaned)

    # If the cleaned query failed, try the original query
    if not resolved_url and cleaned != normalised:
        resolved_url = await _search_duckduckgo(normalised)

    # ── 3. Try Wikimedia Commons (Secondary Fallback) ────────────────────────
    async def _search_wikimedia(search_term: str) -> str | None:
        try:
            async with httpx.AsyncClient(
                timeout=6.0,
                headers={"User-Agent": "WandrAI-Travel-Planner/1.0 (travel-planner app)"},
            ) as client:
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
                    info_list = (page.get("imageinfo") or [])
                    if not info_list: continue
                    thumb = info_list[0].get("thumburl") or info_list[0].get("url")
                    if thumb and not thumb.lower().endswith((".svg", ".ogg", ".webm", ".ogv", ".pdf")):
                        return thumb
        except Exception as exc:
            logger.warning(f"[IMAGE_CACHE] Wikimedia failed for '{search_term}': {exc}")
        return None

    if not resolved_url:
        logger.debug(f"[IMAGE_CACHE] DDG search failed, attempting Wikimedia for '{cleaned}'")
        resolved_url = await _search_wikimedia(cleaned)

    # If everything failed, try just the destination word in Wikimedia
    if not resolved_url:
        terms = cleaned.split()
        if len(terms) > 1:
            fallback_q = terms[-1]
            logger.debug(f"[IMAGE_CACHE] Retrying Wikimedia with fallback '{fallback_q}'")
            resolved_url = await _search_wikimedia(fallback_q)

    # ── 4. Picsum fallback (always returns a valid 800×500 photo) ────────────
    if not resolved_url:
        seed = abs(hash(normalised)) % 1000
        resolved_url = f"https://picsum.photos/seed/{seed}/800/500"
        logger.debug(f"[IMAGE_CACHE] Picsum fallback for '{normalised}' seed={seed}")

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
