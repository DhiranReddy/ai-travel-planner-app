"""A person's hometown: finding it on the map, proving it, and telling home from travel."""

import math
from datetime import datetime, timedelta, timezone
from typing import Optional, Tuple

from backend.models.user import Hometown
from backend.utils.logging_config import logger

# A photo or live location this close to the hometown's centre proves it; metro areas and
# suburbs are wide, so the radius is generous.
VERIFY_RADIUS_KM = 50.0
# Passport stamps this close to home are home, not travel.
HOME_RADIUS_KM = 30.0
# Browser locations vaguer than this (IP-based guesses) can't prove anything.
MAX_LOCATION_ACCURACY_M = 10_000
# A selfie must be fresh, if the camera recorded when it was taken.
SELFIE_MAX_AGE = timedelta(days=2)


def distance_km(a: Tuple[float, float], b: Tuple[float, float]) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(h))


def _from_typed(place: str) -> Hometown:
    parts = [p.strip() for p in place.split(",") if p.strip()]
    return Hometown(
        label=", ".join(parts) or place.strip(),
        city=parts[0] if parts else place.strip(),
        country=parts[-1] if len(parts) > 1 else "",
    )


def home_currency(hometown: Optional[Hometown]) -> str:
    """A new account's currency: rupees for a home in India, otherwise US dollars."""
    return "INR" if hometown and hometown.country_code == "IN" else "USD"


async def resolve_place(place: str, search=None) -> Optional[Hometown]:
    """Look a typed place up on OpenStreetMap.

    Returns None when nothing matches; when the lookup itself fails the place is kept as
    typed (no coordinates) so sign-up never fails on a map outage.
    """
    if search is None:
        from backend.routers.maps import nominatim_search as search  # lazy: router module
    rows = await search({"q": place, "format": "jsonv2", "addressdetails": 1, "limit": 1})
    if rows is None:
        logger.warning("[HOMETOWN] lookup failed; keeping the place as typed")
        return _from_typed(place)
    if not rows:
        return None
    row = rows[0]
    address = row.get("address") or {}
    city = (
        address.get("city") or address.get("town") or address.get("village")
        or address.get("municipality") or address.get("county") or address.get("state")
        or row.get("name") or ""
    )
    country = address.get("country", "")
    return Hometown(
        label=", ".join(p for p in (city, country) if p) or row.get("display_name", place),
        city=city,
        country=country,
        country_code=(address.get("country_code") or "").upper(),
        latitude=float(row["lat"]),
        longitude=float(row["lon"]),
    )


def check_near_home(home: Hometown, point: Tuple[float, float]) -> Optional[str]:
    """Why `point` doesn't prove the hometown, or None if it does."""
    if home.latitude is None or home.longitude is None:
        return "We couldn't place your hometown on the map. Edit it to a nearby city and try again."
    km = distance_km((home.latitude, home.longitude), point)
    if km > VERIFY_RADIUS_KM:
        return (
            f"That's {round(km):,} km from {home.label}. It has to be within "
            f"{round(VERIFY_RADIUS_KM)} km to prove it's home."
        )
    return None


def selfie_too_old(taken: Optional[datetime], now: Optional[datetime] = None) -> bool:
    if taken is None:
        return False
    now = now or datetime.now(timezone.utc).replace(tzinfo=None)
    return now - taken > SELFIE_MAX_AGE


def mark_verified(home: Hometown, via: str) -> Hometown:
    home.verified = True
    home.verified_via = via
    home.verified_at = datetime.now(timezone.utc).replace(tzinfo=None)
    return home


def is_home_stamp(home: Optional[Hometown], city: Optional[str], lat: Optional[float], lon: Optional[float]) -> bool:
    """A stamp counts as home when it's near the hometown or in the same named city."""
    if not home:
        return False
    if home.city and city and home.city.strip().lower() == city.strip().lower():
        return True
    if home.latitude is None or lat is None or lon is None:
        return False
    return distance_km((home.latitude, home.longitude), (lat, lon)) <= HOME_RADIUS_KM


def is_home_country(home: Optional[Hometown], country: Optional[str]) -> bool:
    return bool(home and home.country and country and home.country.strip().lower() == country.strip().lower())
