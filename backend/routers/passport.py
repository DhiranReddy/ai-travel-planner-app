"""
Passport router – Digital travel passport with GPS-verified photo stamps.
Extracts EXIF GPS from uploaded photos, reverse-geocodes locations,
and maintains an aggregate passport card per user.
"""

import io
import mimetypes
import uuid
import secrets
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from bson import ObjectId
from bson.errors import InvalidId
from PIL import Image
from PIL.ExifTags import TAGS, GPSTAGS

from backend.dependencies.auth import get_current_user
from backend.models.user import User
from backend.models.passport import PassportStamp, DigitalPassport
from backend.models.trip import Trip
from backend.models.participant import Participant, ParticipantStatus
from backend.utils.logging_config import logger
from backend.services.file_storage_service import file_storage
from backend.services.image_privacy import is_jpeg, strip_image_metadata
from backend.services.photo_rules import exif_date_taken, not_open_yet, taken_outside_trip
from backend.services.hometown import is_home_country, is_home_stamp

router = APIRouter()

# Accepted photo formats -> extension of the stored copy. MPO is a multi-frame JPEG from
# some cameras; HEIF covers iPhone HEIC photos, which are stored as JPEG so browsers can show them.
_STAMP_FORMATS = {"JPEG": "jpg", "MPO": "jpg", "PNG": "png", "WEBP": "webp", "HEIF": "jpg"}


def _stamp_mime(storage_key: str) -> str:
    return mimetypes.guess_type(storage_key)[0] or "image/jpeg"


# ── EXIF helpers ──────────────────────────────────────────────────────────

def _get_exif_data(image: Image.Image) -> dict:
    """Name -> value for the main, Exif and GPS directories of a photo's EXIF.

    Uses the public getexif() so it works for every format Pillow opens (JPEG, PNG,
    WebP and HEIC), not only JPEG.
    """
    exif_data: dict = {}
    try:
        exif = image.getexif()
    except Exception:
        return exif_data
    for tag_id, value in exif.items():
        exif_data[TAGS.get(tag_id, tag_id)] = value
    for tag_id, value in exif.get_ifd(0x8769).items():  # Exif IFD: DateTimeOriginal lives here
        exif_data[TAGS.get(tag_id, tag_id)] = value
    gps = exif.get_ifd(0x8825)  # GPS IFD
    exif_data["GPSInfo"] = dict(gps) if gps else None
    return exif_data


def _get_gps_info(exif_data: dict) -> dict | None:
    """Extract GPS info from EXIF data."""
    gps_info = exif_data.get("GPSInfo")
    if not gps_info:
        return None
    gps = {}
    for key, val in gps_info.items():
        tag = GPSTAGS.get(key, key)
        gps[tag] = val
    return gps


def _convert_to_degrees(value) -> float:
    """Convert GPS coordinates from EXIF format to decimal degrees."""
    try:
        d = float(value[0])
        m = float(value[1])
        s = float(value[2])
        return d + (m / 60.0) + (s / 3600.0)
    except (TypeError, IndexError, ZeroDivisionError):
        return 0.0


def _extract_gps_coordinates(image: Image.Image) -> tuple[float, float] | None:
    """Extract latitude and longitude from image EXIF. Returns (lat, lon) or None."""
    exif = _get_exif_data(image)
    gps = _get_gps_info(exif)
    if not gps:
        return None

    lat_data = gps.get("GPSLatitude")
    lat_ref = gps.get("GPSLatitudeRef")
    lon_data = gps.get("GPSLongitude")
    lon_ref = gps.get("GPSLongitudeRef")

    if not lat_data or not lon_data:
        return None

    lat = _convert_to_degrees(lat_data)
    lon = _convert_to_degrees(lon_data)

    if lat_ref == "S":
        lat = -lat
    if lon_ref == "W":
        lon = -lon

    # Sanity check
    if lat == 0.0 and lon == 0.0:
        return None

    return (lat, lon)


def _extract_date_taken(image: Image.Image) -> datetime | None:
    """Extract DateTimeOriginal from EXIF."""
    return exif_date_taken(image)


# ── Reverse geocoding ────────────────────────────────────────────────────

async def _reverse_geocode(lat: float, lon: float) -> dict:
    """Reverse-geocode coordinates to city/country using Nominatim."""
    import httpx
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                "https://nominatim.openstreetmap.org/reverse",
                params={
                    "lat": lat,
                    "lon": lon,
                    "format": "json",
                    "zoom": 10,
                    "addressdetails": 1,
                    # Stamps read in English, not the local script (a Riyadh photo said "الرياض").
                    "accept-language": "en",
                },
                headers={"User-Agent": "WandrAI-TravelPlanner/1.0"},
            )
            resp.raise_for_status()
            data = resp.json()
            address = data.get("address", {})
            city = (
                address.get("city")
                or address.get("town")
                or address.get("village")
                or address.get("county")
                or ""
            )
            country = address.get("country", "")
            display = data.get("display_name", "")
            location_name = f"{city}, {country}" if city else display
            return {
                "location_name": location_name,
                "city": city,
                "country": country,
            }
    except Exception as exc:
        logger.warning(f"[PASSPORT] Reverse geocode failed: {exc}")
        return {"location_name": f"{lat:.4f}, {lon:.4f}", "city": "", "country": ""}


# ── Passport stats refresh ───────────────────────────────────────────────

async def _refresh_passport(user: User) -> DigitalPassport:
    """Recalculate aggregate passport stats from all stamps."""
    stamps = await PassportStamp.find({"user_id": str(user.id)}).to_list()

    # Home isn't travel: photos from the hometown stay in the book but don't add to the
    # counts, and the home country isn't a country visited.
    home = user.hometown
    away = [s for s in stamps if not is_home_stamp(home, s.city, s.latitude, s.longitude)]
    countries = list(set(s.country for s in away if s.country and not is_home_country(home, s.country)))
    cities = list(set(s.city for s in away if s.city))
    trip_ids = list(set(s.trip_id for s in away))

    passport = await DigitalPassport.find_one({"user_id": str(user.id)})
    if not passport:
        passport = DigitalPassport(
            user_id=str(user.id),
            user_name=user.name,
            user_avatar=user.avatar_url,
        )

    passport.user_name = user.name
    passport.user_avatar = user.avatar_url
    passport.total_countries = len(countries)
    passport.total_cities = len(cities)
    passport.total_trips = len(trip_ids)
    passport.total_stamps = len(stamps)
    passport.countries_visited = sorted(countries)
    passport.cities_visited = sorted(cities)
    passport.updated_at = datetime.utcnow()

    await passport.save()
    return passport


def _stamp_out(stamp: PassportStamp, home) -> dict:
    item = stamp.to_dict()
    item["is_home"] = is_home_stamp(home, item.get("city"), item.get("latitude"), item.get("longitude"))
    return item


async def _owner(user_id: str) -> User | None:
    try:
        return await User.get(ObjectId(user_id))
    except InvalidId:
        return None


def _member_since(user: User | None) -> str | None:
    """The account's join date, so the passport and Settings show the same 'Member since'."""
    return user.created_at.isoformat() if user and getattr(user, "created_at", None) else None


def _home_out(home, public: bool = False) -> dict | None:
    if not home:
        return None
    if public:  # a shared passport says the hometown is verified, not where it is
        return {"verified": home.verified}
    return {"label": home.label, "country": home.country, "verified": home.verified}


def _not_latin(text: Optional[str]) -> bool:
    """True when a name has letters outside the Latin script, e.g. Arabic or Devanagari."""
    import unicodedata
    for ch in text or "":
        if ch.isalpha() and not unicodedata.name(ch, "").startswith("LATIN"):
            return True
    return False


async def _rename_foreign_stamps(user: User, limit: int = 3) -> bool:
    """Re-geocode older stamps saved in a local script so they read in English.

    A few per visit keeps Nominatim's one-request-a-second rule. Returns True if any changed.
    """
    stamps = await PassportStamp.find({"user_id": str(user.id)}).to_list()
    changed = False
    for stamp in [s for s in stamps if _not_latin(s.city) or _not_latin(s.country)][:limit]:
        if stamp.latitude is None or stamp.longitude is None:
            continue
        geo = await _reverse_geocode(stamp.latitude, stamp.longitude)
        if not geo.get("country") or _not_latin(geo.get("city")) or _not_latin(geo.get("country")):
            continue
        stamp.city, stamp.country = geo["city"], geo["country"]
        if _not_latin(stamp.location_name):  # keep a name the traveller typed in English
            stamp.location_name = geo["location_name"]
        await stamp.save()
        changed = True
    return changed


async def _get_owned_passport(user: User) -> DigitalPassport:
    passport = await DigitalPassport.find_one({"user_id": str(user.id)})
    return passport or await _refresh_passport(user)


async def _require_trip_access(trip_id: str, user: User) -> Trip:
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


# ── Endpoints ─────────────────────────────────────────────────────────────

@router.post("/stamp/{trip_id}")
async def upload_stamp(
    trip_id: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    """
    Upload a photo, extract EXIF GPS, reverse-geocode, and create a passport stamp.
    Rejects photos without GPS EXIF data.
    """
    logger.info(f"[PASSPORT] Stamp upload from {current_user.email} for trip {trip_id}")

    trip = await _require_trip_access(trip_id, current_user)
    # A stamp proves you were there, so it has to come from the trip itself.
    too_early = not_open_yet(trip.start_date, trip.end_date)
    if too_early:
        raise HTTPException(status_code=409, detail=too_early)

    # The type is checked by decoding the image below, not by the browser's label:
    # browsers often send HEIC photos as "application/octet-stream" or with no type.
    # Read file
    contents = await file.read()
    if len(contents) > 20 * 1024 * 1024:  # 20 MB limit
        raise HTTPException(status_code=400, detail="Image too large (max 20 MB)")

    # Parse image and extract GPS
    try:
        image = Image.open(io.BytesIO(contents))
    except Exception:
        raise HTTPException(status_code=400, detail="Could not read image file")
    if image.format not in _STAMP_FORMATS:
        raise HTTPException(status_code=400, detail="Use a JPEG, PNG, WebP or HEIC photo")

    coords = _extract_gps_coordinates(image)
    if not coords:
        raise HTTPException(
            status_code=422,
            detail="This photo doesn't contain GPS location data. "
                   "Please upload a photo taken with location services enabled on your camera/phone. "
                   "Screenshots and edited images won't work.",
        )

    lat, lon = coords
    date_taken = _extract_date_taken(image)
    if date_taken is None:
        raise HTTPException(
            status_code=422,
            detail="This photo has no date, so we can't tell it's from this trip. "
                   "Use the original photo from your phone camera.",
        )
    wrong_trip = taken_outside_trip(date_taken, trip.start_date, trip.end_date)
    if wrong_trip:
        raise HTTPException(status_code=422, detail=wrong_trip)

    # Keep the coordinates we need on the stamp, but store the photo without EXIF so a
    # shared passport never reveals where (or with what) it was taken beyond the stamp itself.
    # The extension comes from the decoded image, never the client filename.
    storage_key = f"stamps/{current_user.id}/{uuid.uuid4().hex}.{_STAMP_FORMATS[image.format]}"
    stored = strip_image_metadata(contents)
    if image.format == "HEIF" and not is_jpeg(stored):
        raise HTTPException(status_code=400, detail="Could not convert this HEIC photo. Try exporting it as JPEG.")
    await file_storage.save_bytes(stored, storage_key, _stamp_mime(storage_key))

    # Reverse geocode
    geo = await _reverse_geocode(lat, lon)

    # Create stamp
    stamp = PassportStamp(
        user_id=str(current_user.id),
        trip_id=trip_id,
        image_url="",
        storage_key=storage_key,
        latitude=lat,
        longitude=lon,
        location_name=geo["location_name"],
        city=geo["city"],
        country=geo["country"],
        date_taken=date_taken,
        verified=True,
    )
    await stamp.insert()
    stamp.image_url = f"/passport/stamps/{stamp.id}/image"
    await stamp.save()

    # Refresh aggregate passport
    await _refresh_passport(current_user)

    logger.info(
        f"[PASSPORT] Stamp created: {stamp.id} at {geo['location_name']} "
        f"({lat:.4f}, {lon:.4f})"
    )
    return stamp.to_dict()


@router.get("")
async def get_passport(
    current_user: User = Depends(get_current_user),
):
    """Get current user's digital passport data."""
    if await _rename_foreign_stamps(current_user):
        await _refresh_passport(current_user)
    passport = await _get_owned_passport(current_user)
    if not passport:
        # Create empty passport
        passport = await _refresh_passport(current_user)

    return passport.to_dict()


@router.get("/card")
async def get_passport_card(
    current_user: User = Depends(get_current_user),
):
    """Generate passport card data with stats and top stamps for rendering."""
    passport = await _get_owned_passport(current_user)
    if not passport:
        passport = await _refresh_passport(current_user)

    # Get the latest 9 stamps for the photo grid
    stamps = await PassportStamp.find({"user_id": str(current_user.id)}).sort([("created_at", -1)]).limit(9).to_list()

    return {
        "passport": {**passport.to_dict(), "member_since": _member_since(current_user)},
        "stamps": [_stamp_out(s, current_user.hometown) for s in stamps],
        "share_enabled": bool(passport.share_token),
        "hometown": _home_out(current_user.hometown),
    }


@router.get("/stamps")
async def get_stamps(
    trip_id: Optional[str] = None,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
):
    """List all stamps for the current user, optionally filtered by trip."""
    query_filter = {"user_id": str(current_user.id)}
    if trip_id:
        query_filter["trip_id"] = trip_id

    skip = (page - 1) * limit
    stamps = await PassportStamp.find(
        query_filter
    ).sort([("created_at", -1)]).skip(skip).limit(limit).to_list()

    total = await PassportStamp.find(query_filter).count()

    return {
        "items": [_stamp_out(s, current_user.hometown) for s in stamps],
        "total": total,
        "page": page,
        "limit": limit,
    }


@router.delete("/stamps/{stamp_id}")
async def delete_stamp(
    stamp_id: str,
    current_user: User = Depends(get_current_user),
):
    """Remove a stamp."""
    try:
        stamp = await PassportStamp.get(ObjectId(stamp_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid stamp ID format") from exc
    if not stamp:
        raise HTTPException(status_code=404, detail="Stamp not found")
    if stamp.user_id != str(current_user.id):
        raise HTTPException(status_code=403, detail="Not your stamp")

    if stamp.storage_key:
        await file_storage.delete_file(stamp.storage_key)

    await stamp.delete()
    await _refresh_passport(current_user)

    return {"message": "Stamp removed"}


@router.get("/stamps/{stamp_id}/image")
async def get_stamp_image(
    stamp_id: str,
    current_user: User = Depends(get_current_user),
):
    """Serve a stamp photo to its owner only (the original keeps EXIF GPS)."""
    try:
        stamp = await PassportStamp.get(ObjectId(stamp_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid stamp ID format") from exc
    if not stamp or stamp.user_id != str(current_user.id) or not stamp.storage_key:
        raise HTTPException(status_code=404, detail="Stamp image not found")
    try:
        return await file_storage.download_response(
            stamp.storage_key, stamp.storage_key.rsplit("/", 1)[-1], _stamp_mime(stamp.storage_key)
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Stamp image not found") from exc


@router.post("/share-link")
async def create_passport_share_link(current_user: User = Depends(get_current_user)):
    """Explicitly create or reuse an unguessable public passport link."""
    passport = await _get_owned_passport(current_user)
    if not passport.share_token:
        passport.share_token = secrets.token_urlsafe(32)
        await passport.save()
    return {"share_token": passport.share_token}


@router.delete("/share-link")
async def revoke_passport_share_link(current_user: User = Depends(get_current_user)):
    passport = await _get_owned_passport(current_user)
    passport.share_token = None
    await passport.save()
    return {"message": "Passport share link revoked"}


@router.get("/share/{share_token}")
async def get_shared_passport(share_token: str):
    """View a passport only through an explicitly issued capability link."""
    passport = await DigitalPassport.find_one({"share_token": share_token})
    if not passport:
        raise HTTPException(status_code=404, detail="Passport not found")

    stamps = await PassportStamp.find({"user_id": passport.user_id}).sort([("created_at", -1)]).limit(9).to_list()
    owner = await _owner(passport.user_id)
    home = owner.hometown if owner else None

    public_passport = {**passport.to_dict(), "member_since": _member_since(owner)}
    public_passport.pop("user_id", None)
    public_stamps = []
    for stamp in stamps:
        item = _stamp_out(stamp, home)
        item.pop("user_id", None)
        item.pop("trip_id", None)
        item.pop("file_id", None)
        item.pop("image_url", None)
        item.pop("latitude", None)
        item.pop("longitude", None)
        public_stamps.append(item)

    return {
        "passport": public_passport,
        "stamps": public_stamps,
        "hometown": _home_out(home, public=True),
    }
