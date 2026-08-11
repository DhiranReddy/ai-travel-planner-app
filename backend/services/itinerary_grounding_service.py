"""
Itinerary grounding service.

The AI model proposes the *shape* of each day (themes, activities, meal stops),
but a small language model will happily invent restaurant names, addresses and
opening hours. Shipping those to a real traveller destroys trust the moment a
place turns out not to exist.

This service takes the AI-generated ``daily_schedule`` and grounds every
place-like activity against **Google Places** (via the existing
``ExternalAPIService``). Each activity is annotated with a ``place`` object that
either carries verified real-world data (name, address, coordinates, rating,
price level, a Google Maps link and a photo reference) or is explicitly marked
``verified: False`` so the UI can be honest about what has and hasn't been
confirmed.

Design goals:
- **Never fabricate.** Mock/fallback results (returned when no API key is
  configured) are treated as *unverified* — we never attach a fake address.
- **Never break generation.** Any failure degrades to "unverified"; the trip
  plan is always returned.
- **Be quota-friendly.** Identical queries are cached and lookups run with
  bounded concurrency.
"""

import asyncio
import math
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote_plus

from backend.services.external_api_service import external_api_service
from backend.utils.logging_config import logger


# Activity phrases that are not real, searchable places. We skip grounding these
# so we don't resolve "Free time" to some random cafe.
_SKIP_KEYWORDS = (
    "free time", "leisure", "relax", "rest", "downtime", "optional",
    "check in", "check-in", "check out", "check-out", "checkout",
    "breakfast at hotel", "return to hotel", "back to hotel", "overnight",
    "departure", "arrival", "depart", "arrive", "travel to", "transfer to",
    "transfer", "flight", "drive to", "head to the airport", "airport transfer",
)

# Leading verbs/phrases stripped from an activity to isolate the place name.
_LEADING_NOISE = (
    "visit the", "visit", "explore the", "explore", "discover", "see the", "see",
    "tour the", "tour", "check out", "stop by", "stop at", "walk around",
    "wander through", "enjoy", "experience", "head to", "go to",
    "lunch at", "dinner at", "breakfast at", "brunch at", "eat at", "dine at",
    "grab lunch at", "grab dinner at", "coffee at", "drinks at",
)

_EARTH_RADIUS_KM = 6371.0
# A day that requires more than this much point-to-point travel (straight-line)
# is flagged so the user can rebalance it.
_HIGH_TRAVEL_THRESHOLD_KM = 25.0


class ItineraryGroundingService:
    """Grounds AI-generated itineraries against real place data."""

    def __init__(self, max_concurrency: int = 5) -> None:
        self._max_concurrency = max_concurrency

    async def ground_itinerary(
        self,
        daily_schedule: List[Dict[str, Any]],
        destination: str,
        *,
        optimize_route: bool = False,
    ) -> Dict[str, Any]:
        """
        Enrich every place-like activity in ``daily_schedule`` with verified
        Google Places data.

        Args:
            daily_schedule: List of day dicts, each with an ``activities`` list.
            destination: Human-readable destination, used to bias searches
                (e.g. "Paris, France").
            optimize_route: If True, reorder each day's verified stops with a
                nearest-neighbour pass to reduce backtracking. Off by default so
                we never reshuffle meals into a nonsensical order.

        Returns:
            ``{"daily_schedule": [...enriched...], "stats": {...}}``. The input
            is enriched in place and also returned.
        """
        if not daily_schedule:
            return {"daily_schedule": daily_schedule, "stats": self._empty_stats()}

        try:
            # 1. Collect every unique query up front so we can cache + batch.
            queries: Dict[str, Optional[Tuple[Dict[str, Any], Dict[str, Any]]]] = {}
            for day in daily_schedule:
                for activity in day.get("activities", []) or []:
                    query = self._build_query(activity, destination)
                    if query is not None:
                        queries.setdefault(query, None)

            # 2. Resolve all queries concurrently (bounded), once each.
            resolved = await self._resolve_queries(list(queries.keys()))

            # 3. Attach the `place` object to each activity.
            total = verified = 0
            for day in daily_schedule:
                for activity in day.get("activities", []) or []:
                    query = self._build_query(activity, destination)
                    if query is None:
                        activity["place"] = {"verified": False, "reason": "not_a_place"}
                        continue
                    total += 1
                    place = resolved.get(query)
                    if place is not None:
                        activity["place"] = place
                        verified += 1
                    else:
                        activity["place"] = {"verified": False, "reason": "not_found"}

                # 4. Per-day route awareness from the verified coordinates.
                self._annotate_day_route(day, optimize_route=optimize_route)

            stats = {
                "total_places": total,
                "verified_places": verified,
                "verification_rate": round(verified / total, 2) if total else 0.0,
                "grounding_available": external_api_service.api_key is not None,
            }
            logger.info(
                f"[GROUNDING] Verified {verified}/{total} places for '{destination}'"
            )
            return {"daily_schedule": daily_schedule, "stats": stats}
        except Exception as e:  # never let grounding break generation
            logger.warning(f"[GROUNDING] Skipped due to error: {str(e)}")
            return {"daily_schedule": daily_schedule, "stats": self._empty_stats()}

    # ------------------------------------------------------------------ helpers

    async def _resolve_queries(
        self, queries: List[str]
    ) -> Dict[str, Optional[Dict[str, Any]]]:
        """Look up every query against Google Places with bounded concurrency."""
        semaphore = asyncio.Semaphore(self._max_concurrency)

        async def _one(q: str) -> Tuple[str, Optional[Dict[str, Any]]]:
            async with semaphore:
                return q, await self._lookup_place(q)

        results = await asyncio.gather(*(_one(q) for q in queries))
        return dict(results)

    async def _lookup_place(self, query: str) -> Optional[Dict[str, Any]]:
        """
        Resolve a single query to a verified ``place`` dict, or ``None`` if it
        cannot be confirmed. Mock/fallback results are treated as unverified so
        we never attach fabricated data.
        """
        try:
            data = await external_api_service.search_places(query=query)
        except Exception as e:
            logger.debug(f"[GROUNDING] Lookup failed for '{query}': {str(e)}")
            return None

        results = (data or {}).get("results") or []
        if not results:
            return None

        top = results[0]
        place_id = top.get("place_id", "")

        # Fallback/mock results are not real confirmations.
        if not place_id or str(place_id).startswith("mock_"):
            return None

        location = (top.get("geometry") or {}).get("location") or {}
        lat, lng = location.get("lat"), location.get("lng")

        photo_ref = None
        photos = top.get("photos") or []
        if photos and isinstance(photos, list):
            photo_ref = photos[0].get("photo_reference")

        return {
            "verified": True,
            "name": top.get("name"),
            "address": top.get("formatted_address"),
            "lat": lat,
            "lng": lng,
            "rating": top.get("rating"),
            "user_ratings_total": top.get("user_ratings_total"),
            "price_level": top.get("price_level"),
            "place_id": place_id,
            "maps_url": self._maps_url(place_id, top.get("name")),
            "photo_reference": photo_ref,
        }

    def _build_query(
        self, activity: Dict[str, Any], destination: str
    ) -> Optional[str]:
        """
        Build a Google Places text query for an activity, or ``None`` if the
        activity is not a real place worth resolving.
        """
        raw = (activity.get("activity") or activity.get("name") or "").strip()
        if not raw or len(raw) < 3:
            return None

        lowered = raw.lower()
        if any(keyword in lowered for keyword in _SKIP_KEYWORDS):
            return None

        name = self._strip_leading_noise(raw)
        if not name:
            return None

        # Prefer a specific location on the activity, else the trip destination.
        location = (activity.get("location") or "").strip()
        place_context = location if location and location.lower() != name.lower() else destination

        return f"{name}, {place_context}".strip(", ").strip()

    @staticmethod
    def _strip_leading_noise(text: str) -> str:
        """Remove leading verbs like 'Visit', 'Lunch at' to isolate the place."""
        cleaned = text.strip().lstrip("-*•").strip()
        lowered = cleaned.lower()
        for phrase in _LEADING_NOISE:
            if lowered.startswith(phrase + " "):
                cleaned = cleaned[len(phrase):].strip()
                break
        # Drop trailing parentheticals / descriptions after a dash or colon.
        for sep in (" - ", " – ", ": "):
            if sep in cleaned:
                cleaned = cleaned.split(sep)[0].strip()
        return cleaned

    @staticmethod
    def _maps_url(place_id: str, name: Optional[str]) -> str:
        """Build a stable Google Maps link that opens the exact place."""
        base = "https://www.google.com/maps/search/?api=1"
        if name:
            return f"{base}&query={quote_plus(name)}&query_place_id={place_id}"
        return f"{base}&query_place_id={place_id}"

    def _annotate_day_route(self, day: Dict[str, Any], *, optimize_route: bool) -> None:
        """
        Compute total straight-line travel for a day's verified stops and flag
        days that require a lot of back-and-forth. Optionally reorder stops by a
        nearest-neighbour pass.
        """
        activities = day.get("activities", []) or []
        coords: List[Tuple[int, float, float]] = []
        for idx, activity in enumerate(activities):
            place = activity.get("place") or {}
            if place.get("verified") and place.get("lat") is not None and place.get("lng") is not None:
                coords.append((idx, place["lat"], place["lng"]))

        if len(coords) < 2:
            day["route_info"] = {"total_distance_km": 0.0, "high_travel": False, "stops": len(coords)}
            return

        if optimize_route:
            order = self._nearest_neighbour_order(coords)
            reordered = [activities[i] for i, _, _ in order] + [
                a for j, a in enumerate(activities)
                if j not in {i for i, _, _ in coords}
            ]
            day["activities"] = reordered
            coords = order

        total_km = 0.0
        for (_, lat1, lng1), (_, lat2, lng2) in zip(coords, coords[1:]):
            total_km += self._haversine_km(lat1, lng1, lat2, lng2)

        day["route_info"] = {
            "total_distance_km": round(total_km, 1),
            "high_travel": total_km > _HIGH_TRAVEL_THRESHOLD_KM,
            "stops": len(coords),
        }

    @staticmethod
    def _nearest_neighbour_order(
        coords: List[Tuple[int, float, float]]
    ) -> List[Tuple[int, float, float]]:
        """Greedy nearest-neighbour ordering starting from the first stop."""
        remaining = coords[:]
        ordered = [remaining.pop(0)]
        while remaining:
            _, lat, lng = ordered[-1]
            nearest_idx = min(
                range(len(remaining)),
                key=lambda k: ItineraryGroundingService._haversine_km(
                    lat, lng, remaining[k][1], remaining[k][2]
                ),
            )
            ordered.append(remaining.pop(nearest_idx))
        return ordered

    @staticmethod
    def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
        """Great-circle distance between two lat/lng points in kilometres."""
        p1, p2 = math.radians(lat1), math.radians(lat2)
        dphi = math.radians(lat2 - lat1)
        dlambda = math.radians(lng2 - lng1)
        a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlambda / 2) ** 2
        return 2 * _EARTH_RADIUS_KM * math.asin(math.sqrt(a))

    @staticmethod
    def _empty_stats() -> Dict[str, Any]:
        return {
            "total_places": 0,
            "verified_places": 0,
            "verification_rate": 0.0,
            "grounding_available": external_api_service.api_key is not None,
        }


# Singleton instance
itinerary_grounding_service = ItineraryGroundingService()
