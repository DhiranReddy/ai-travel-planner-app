"""
Map-based itinerary builder router endpoints
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from bson import ObjectId
from bson.errors import InvalidId
from datetime import datetime, timedelta

from backend.dependencies.auth import get_current_user
from backend.models.user import User
from backend.models.trip import Trip
from backend.models.itinerary import Itinerary
from backend.models.participant import Participant, ParticipantStatus
from backend.schemas.map_builder import (
    POISchema, CreatePOISchema, OptimizedItinerarySchema, NearbyPOIsSchema,
    NearbyPOIsRequestSchema, GeocodingSchema, MapViewSchema, CoordinateSchema,
    OptimizeRouteSchema, DailyItinerarySchema
)
from backend.services.map_builder_service import MapBuilderService, POI, Coordinate
import logging

logger = logging.getLogger(__name__)

router = APIRouter()
map_service = MapBuilderService()


async def verify_trip_access(trip_id: str, user: User) -> Trip:
    """Verify the caller owns or is an accepted participant in the trip."""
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


async def _get_daily_schedule(trip: Trip) -> list[dict]:
    itinerary = await Itinerary.find({"trip_id": str(trip.id)}).sort("-version").first_or_none()
    return itinerary.daily_schedule if itinerary and itinerary.daily_schedule else []


def _schedule_date(day: dict, trip: Trip, day_index: int) -> datetime:
    value = day.get("date")
    if isinstance(value, datetime):
        return value
    if value:
        try:
            return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except ValueError:
            pass
    return trip.start_date + timedelta(days=day_index)


@router.get(
    "/trips/{trip_id}/map-view",
    response_model=MapViewSchema,
    tags=["Map Builder"],
    summary="Get complete map view of trip itinerary",
    description="Retrieve all POIs and routes organized by day"
)
async def get_map_view(
    trip_id: str,
    user: User = Depends(get_current_user)
) -> MapViewSchema:
    """Get the complete map view of the trip's itinerary"""
    trip = await verify_trip_access(trip_id, user)
    
    daily_itineraries = []
    total_distance = 0
    total_time = 0
    daily_schedule = await _get_daily_schedule(trip)

    if daily_schedule:
        for day_idx, day_plan in enumerate(daily_schedule):
            # Extract POIs from this day
            pois = []
            
            # Collect all activities from different categories
            activities = []
            if day_plan.get("activities"):
                activities.extend([
                    {"name": a.get("name") or a.get("activity", "Activity"),
                     "address": a.get("address") or a.get("location", ""),
                     "category": "activity",
                     "place_id": a.get("place_id") or a.get("id", f"activity_{i}"),
                     "coordinate": Coordinate(
                         latitude=a.get("latitude", 0),
                         longitude=a.get("longitude", 0)
                     )}
                    for i, a in enumerate(day_plan.get("activities", [])) if isinstance(a, dict)
                ])
            
            if day_plan.get("restaurants"):
                activities.extend([
                    {"name": r.get("name", "Restaurant"),
                     "address": r.get("address", ""),
                     "category": "restaurant",
                     "place_id": r.get("id", f"restaurant_{i}"),
                     "coordinate": Coordinate(
                         latitude=r.get("latitude", 0),
                         longitude=r.get("longitude", 0)
                     )}
                    for i, r in enumerate(day_plan.get("restaurants", [])) if isinstance(r, dict)
                ])
            
            if day_plan.get("attractions"):
                activities.extend([
                    {"name": a.get("name", "Attraction"),
                     "address": a.get("address", ""),
                     "category": "attraction",
                     "place_id": a.get("id", f"attraction_{i}"),
                     "coordinate": Coordinate(
                         latitude=a.get("latitude", 0),
                         longitude=a.get("longitude", 0)
                     )}
                    for i, a in enumerate(day_plan.get("attractions", [])) if isinstance(a, dict)
                ])
            
            # Create POI objects
            for idx, activity in enumerate(activities):
                poi = POI(
                    id=f"day_{day_idx}_poi_{idx}",
                    name=activity["name"],
                    coordinate=activity["coordinate"],
                    address=activity["address"],
                    place_id=activity["place_id"],
                    category=activity["category"],
                    duration_minutes=60
                )
                pois.append(poi)
            
            # Calculate distances between consecutive POIs (simplified)
            day_distance = 0
            day_time = 0
            
            for i in range(len(pois) - 1):
                distance = map_service._haversine_distance(
                    pois[i].coordinate.latitude,
                    pois[i].coordinate.longitude,
                    pois[i + 1].coordinate.latitude,
                    pois[i + 1].coordinate.longitude
                )
                day_distance += distance
                day_time += int((distance / 60) * 60)  # Rough estimate
            
            total_distance += day_distance
            total_time += day_time + (len(pois) * 60)  # Add POI duration
            
            daily_itineraries.append(
                DailyItinerarySchema(
                    day_index=day_idx,
                    date=_schedule_date(day_plan, trip, day_idx),
                    pois=[POISchema(
                        id=p.id,
                        name=p.name,
                        coordinate={"latitude": p.coordinate.latitude, "longitude": p.coordinate.longitude},
                        address=p.address,
                        place_id=p.place_id,
                        category=p.category,
                        duration_minutes=p.duration_minutes
                    ) for p in pois],
                    route_segments=[],
                    total_distance_km=round(day_distance, 2),
                    total_travel_time_minutes=day_time
                )
            )
    
    return MapViewSchema(
        trip_id=trip_id,
        daily_itineraries=daily_itineraries,
        total_trip_distance_km=round(total_distance, 2),
        total_trip_travel_time_minutes=total_time
    )


@router.post(
    "/trips/{trip_id}/optimize-route",
    response_model=OptimizedItinerarySchema,
    tags=["Map Builder"],
    summary="Optimize POI order for minimal travel",
    description="Reorder POIs to minimize total travel distance"
)
async def optimize_route(
    trip_id: str,
    request: OptimizeRouteSchema,
    user: User = Depends(get_current_user)
) -> OptimizedItinerarySchema:
    """Optimize the order of POIs for a specific day to minimize travel distance"""
    trip = await verify_trip_access(trip_id, user)

    daily_schedule = await _get_daily_schedule(trip)
    if not daily_schedule:
        raise HTTPException(status_code=400, detail="Trip has no itinerary")
    
    if request.day_index < 0 or request.day_index >= len(daily_schedule):
        raise HTTPException(status_code=400, detail="Invalid day index")
    
    day_plan = daily_schedule[request.day_index]
    
    # Collect all POIs for this day
    pois = []
    for activities_list, category in [
        (day_plan.get("activities") or [], "activity"),
        (day_plan.get("restaurants") or [], "restaurant"),
        (day_plan.get("attractions") or [], "attraction")
    ]:
        for idx, activity in enumerate(activities_list):
            if not isinstance(activity, dict):
                continue
            poi = POI(
                id=f"{category}_{idx}",
                name=activity.get("name") or activity.get("activity", "POI"),
                coordinate=Coordinate(
                    latitude=activity.get("latitude", 0),
                    longitude=activity.get("longitude", 0)
                ),
                address=activity.get("address", ""),
                place_id=activity.get("id", ""),
                category=category,
                duration_minutes=60
            )
            pois.append(poi)
    
    if len(pois) < 2:
        raise HTTPException(status_code=400, detail="Need at least 2 POIs for route optimization")
    
    # Optimize route
    start_time = datetime.now()
    optimized_pois, route_segments = await map_service.optimize_route(pois, start_time)
    
    # Calculate statistics
    total_distance = sum(seg.distance_km for seg in route_segments)
    total_time = sum(seg.duration_minutes for seg in route_segments)
    
    # Estimate savings (original vs optimized)
    original_distance = sum(
        map_service._haversine_distance(
            pois[i].coordinate.latitude,
            pois[i].coordinate.longitude,
            pois[i + 1].coordinate.latitude,
            pois[i + 1].coordinate.longitude
        )
        for i in range(len(pois) - 1)
    )
    savings_km = original_distance - total_distance
    
    return OptimizedItinerarySchema(
        day_index=request.day_index,
        pois=[POISchema(
            id=p.id,
            name=p.name,
            coordinate={"latitude": p.coordinate.latitude, "longitude": p.coordinate.longitude},
            address=p.address,
            place_id=p.place_id,
            category=p.category,
            duration_minutes=p.duration_minutes,
            arrival_time=p.arrival_time
        ) for p in optimized_pois],
        route_segments=[{
            "from_poi_id": seg.from_poi_id,
            "to_poi_id": seg.to_poi_id,
            "distance_km": seg.distance_km,
            "duration_minutes": seg.duration_minutes,
            "departure_time": seg.departure_time,
            "arrival_time": seg.arrival_time,
            "mode": seg.mode
        } for seg in route_segments],
        total_distance_km=round(total_distance, 2),
        total_travel_time_minutes=total_time,
        optimization_savings=f"Saved {round(savings_km, 1)} km of travel"
    )


@router.post(
    "/map/geocode",
    response_model=CoordinateSchema,
    tags=["Map Builder"],
    summary="Geocode an address to coordinates",
    description="Convert an address to latitude/longitude coordinates"
)
async def geocode_address(
    request: GeocodingSchema,
    user: User = Depends(get_current_user)
) -> CoordinateSchema:
    """Convert an address to geographic coordinates"""
    try:
        coordinate = await map_service.geocode_address(request.address)
        return CoordinateSchema(
            latitude=coordinate.latitude,
            longitude=coordinate.longitude
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Geocoding error: {e}")
        raise HTTPException(status_code=500, detail="Geocoding failed")


@router.post(
    "/map/nearby-pois",
    response_model=List[NearbyPOIsSchema],
    tags=["Map Builder"],
    summary="Find nearby POIs around a location",
    description="Search for restaurants, attractions, etc. near coordinates"
)
async def find_nearby_pois(
    request: NearbyPOIsRequestSchema,
    user: User = Depends(get_current_user)
) -> List[NearbyPOIsSchema]:
    """Find nearby points of interest"""
    coordinate = Coordinate(
        latitude=request.latitude,
        longitude=request.longitude
    )
    
    try:
        nearby = await map_service.find_nearby_pois(
            coordinate,
            radius_meters=request.radius_meters,
            poi_type=request.poi_type.value
        )
        return [NearbyPOIsSchema(**poi) for poi in nearby]
    except Exception as e:
        logger.error(f"Nearby POIs search error: {e}")
        raise HTTPException(status_code=500, detail="POI search failed")


@router.get(
    "/trips/{trip_id}/route-summary",
    tags=["Map Builder"],
    summary="Get route summary statistics",
    description="Get total distance, time, and other route statistics"
)
async def get_route_summary(
    trip_id: str,
    day_index: int,
    user: User = Depends(get_current_user)
):
    """Get route summary for a specific day"""
    trip = await verify_trip_access(trip_id, user)

    daily_schedule = await _get_daily_schedule(trip)
    if not daily_schedule:
        raise HTTPException(status_code=400, detail="Trip has no itinerary")
    
    if day_index < 0 or day_index >= len(daily_schedule):
        raise HTTPException(status_code=400, detail="Invalid day index")
    
    day_plan = daily_schedule[day_index]
    
    # Count POIs
    poi_count = 0
    if day_plan.get("activities"):
        poi_count += len(day_plan["activities"])
    if day_plan.get("restaurants"):
        poi_count += len(day_plan["restaurants"])
    if day_plan.get("attractions"):
        poi_count += len(day_plan["attractions"])
    
    return {
        "day_index": day_index,
        "poi_count": poi_count,
        "estimated_walking_time_minutes": poi_count * 30,
        "categories": {
            "activities": len(day_plan.get("activities") or []),
            "restaurants": len(day_plan.get("restaurants") or []),
            "attractions": len(day_plan.get("attractions") or [])
        }
    }
