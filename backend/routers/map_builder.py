"""
Map-based itinerary builder router endpoints
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from bson import ObjectId
from datetime import datetime

from backend.dependencies.auth import get_current_user
from backend.models.user import User
from backend.models.trip import Trip
from backend.schemas.map_builder import (
    POISchema, CreatePOISchema, OptimizedItinerarySchema, NearbyPOIsSchema,
    NearbyPOIsRequestSchema, GeocodingSchema, MapViewSchema, CoordinateSchema,
    OptimizeRouteSchema, DailyItinerarySchema
)
from backend.services.map_builder_service import MapBuilderService, POI, Coordinate
from backend.utils.exceptions import TripNotFoundError, UnauthorizedError
import logging

logger = logging.getLogger(__name__)

router = APIRouter()
map_service = MapBuilderService()


async def verify_trip_access(trip_id: str, user: User) -> Trip:
    """Verify user has access to the trip"""
    try:
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFoundError(trip_id)
        
        # Check if user is a participant in the trip
        if user.id not in trip.participants:
            raise UnauthorizedError("You are not a participant in this trip")
        
        return trip
    except Exception as e:
        if isinstance(e, (TripNotFoundError, UnauthorizedError)):
            raise
        raise HTTPException(status_code=500, detail="Error verifying trip access")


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
    
    if trip.itinerary and trip.itinerary.daily_plan:
        for day_idx, day_plan in enumerate(trip.itinerary.daily_plan):
            # Extract POIs from this day
            pois = []
            
            # Collect all activities from different categories
            activities = []
            if day_plan.activities:
                activities.extend([
                    {"name": a.get("name", "Activity"), 
                     "address": a.get("address", ""), 
                     "category": "activity",
                     "place_id": a.get("id", f"activity_{i}"),
                     "coordinate": Coordinate(
                         latitude=a.get("latitude", 0),
                         longitude=a.get("longitude", 0)
                     )}
                    for i, a in enumerate(day_plan.activities)
                ])
            
            if day_plan.restaurants:
                activities.extend([
                    {"name": r.get("name", "Restaurant"),
                     "address": r.get("address", ""),
                     "category": "restaurant",
                     "place_id": r.get("id", f"restaurant_{i}"),
                     "coordinate": Coordinate(
                         latitude=r.get("latitude", 0),
                         longitude=r.get("longitude", 0)
                     )}
                    for i, r in enumerate(day_plan.restaurants)
                ])
            
            if day_plan.attractions:
                activities.extend([
                    {"name": a.get("name", "Attraction"),
                     "address": a.get("address", ""),
                     "category": "attraction",
                     "place_id": a.get("id", f"attraction_{i}"),
                     "coordinate": Coordinate(
                         latitude=a.get("latitude", 0),
                         longitude=a.get("longitude", 0)
                     )}
                    for i, a in enumerate(day_plan.attractions)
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
                    date=day_plan.date if hasattr(day_plan, "date") else datetime.now(),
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
    
    if not trip.itinerary or not trip.itinerary.daily_plan:
        raise HTTPException(status_code=400, detail="Trip has no itinerary")
    
    if request.day_index >= len(trip.itinerary.daily_plan):
        raise HTTPException(status_code=400, detail="Invalid day index")
    
    day_plan = trip.itinerary.daily_plan[request.day_index]
    
    # Collect all POIs for this day
    pois = []
    for activities_list, category in [
        (day_plan.activities if day_plan.activities else [], "activity"),
        (day_plan.restaurants if day_plan.restaurants else [], "restaurant"),
        (day_plan.attractions if day_plan.attractions else [], "attraction")
    ]:
        for idx, activity in enumerate(activities_list):
            poi = POI(
                id=f"{category}_{idx}",
                name=activity.get("name", "POI"),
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
    
    if not trip.itinerary or not trip.itinerary.daily_plan:
        raise HTTPException(status_code=400, detail="Trip has no itinerary")
    
    if day_index >= len(trip.itinerary.daily_plan):
        raise HTTPException(status_code=400, detail="Invalid day index")
    
    day_plan = trip.itinerary.daily_plan[day_index]
    
    # Count POIs
    poi_count = 0
    if day_plan.activities:
        poi_count += len(day_plan.activities)
    if day_plan.restaurants:
        poi_count += len(day_plan.restaurants)
    if day_plan.attractions:
        poi_count += len(day_plan.attractions)
    
    return {
        "day_index": day_index,
        "poi_count": poi_count,
        "estimated_walking_time_minutes": poi_count * 30,
        "categories": {
            "activities": len(day_plan.activities or []),
            "restaurants": len(day_plan.restaurants or []),
            "attractions": len(day_plan.attractions or [])
        }
    }
