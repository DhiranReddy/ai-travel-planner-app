"""Hometown: set it, and prove it with a photo taken there or a selfie from there.

Neither picture is kept: only the outcome (verified, how, when) is stored.
"""

import io

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from PIL import Image

from backend.dependencies.auth import get_current_active_user
from backend.models.trip import Trip
from backend.models.user import User
from backend.routers.auth import _user_response
from backend.schemas.user import HometownUpdate, UserResponse
from backend.services import hometown as rules
from backend.services.photo_rules import exif_date_taken
from backend.utils.rate_limiter import get_rate_limit, limiter

router = APIRouter()

MAX_PHOTO_BYTES = 15 * 1024 * 1024


async def _read_image(file: UploadFile) -> Image.Image:
    data = await file.read(MAX_PHOTO_BYTES + 1)
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Use a photo under 15 MB.")
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
        return image
    except Exception as exc:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY, "That file isn't a photo we can read. Use JPG, PNG or iPhone HEIC."
        ) from exc


async def _home_with_coordinates(user: User):
    home = user.hometown
    if not home:
        raise HTTPException(status.HTTP_409_CONFLICT, "Add your hometown first.")
    if home.latitude is None:  # saved as typed during a map outage: try placing it again
        found = await rules.resolve_place(home.label)
        if found and found.latitude is not None:
            user.hometown = home = found
    return home


async def _save_verified(user: User, via: str) -> UserResponse:
    rules.mark_verified(user.hometown, via)
    await user.save()
    return _user_response(user)


@router.put("", response_model=UserResponse)
async def set_hometown(payload: HometownUpdate, current_user: User = Depends(get_current_active_user)):
    """Set or change the hometown. A changed hometown has to be verified again."""
    found = await rules.resolve_place(payload.place)
    if found is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "We couldn't find that place. Try the city and country, like \"Pune, India\".",
        )
    current = current_user.hometown
    same_place = (
        current is not None and current.latitude is not None and found.latitude is not None
        and rules.distance_km((current.latitude, current.longitude), (found.latitude, found.longitude)) < 1
    )
    if not same_place:
        from backend.routers.passport import _refresh_passport

        current_user.hometown = found
        if current is None and await Trip.find(Trip.owner_id == str(current_user.id)).count() == 0:
            # Google sign-ups pick a hometown here, not at sign-up. With no trips yet, no budget
            # is in the old currency, so it can follow home like it does at sign-up.
            current_user.currency_preference = rules.home_currency(found)
        await current_user.save()
        await _refresh_passport(current_user)  # home stamps stop (or start) counting
    return _user_response(current_user)


@router.post("/verify/photo", response_model=UserResponse)
@limiter.limit(get_rate_limit("auth"))
async def verify_with_photo(
    request: Request,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
):
    """Prove the hometown with a photo whose GPS location is near it."""
    from backend.routers.passport import _extract_gps_coordinates

    home = await _home_with_coordinates(current_user)
    image = await _read_image(file)
    point = _extract_gps_coordinates(image)
    if not point:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "This photo has no location. Use an original photo from your phone camera with location turned on.",
        )
    problem = rules.check_near_home(home, point)
    if problem:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, problem)
    return await _save_verified(current_user, "photo")


@router.post("/verify/selfie", response_model=UserResponse)
@limiter.limit(get_rate_limit("auth"))
async def verify_with_selfie(
    request: Request,
    file: UploadFile = File(...),
    latitude: float = Form(..., ge=-90, le=90),
    longitude: float = Form(..., ge=-180, le=180),
    accuracy: float = Form(..., ge=0),
    current_user: User = Depends(get_current_active_user),
):
    """Prove the hometown with a fresh selfie and the device's current location."""
    home = await _home_with_coordinates(current_user)
    image = await _read_image(file)
    if rules.selfie_too_old(exif_date_taken(image)):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Take a new selfie now rather than using an old one.")
    if accuracy > rules.MAX_LOCATION_ACCURACY_M:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Your location is too rough to prove anything. Turn on precise location and try again.",
        )
    problem = rules.check_near_home(home, (latitude, longitude))
    if problem:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, problem)
    return await _save_verified(current_user, "selfie")
