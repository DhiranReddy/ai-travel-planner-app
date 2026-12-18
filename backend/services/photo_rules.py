"""When a trip photo counts as being from that trip.

Passport stamps and the trip's Photos tab both use these rules: a photo has to be taken
during the trip, give or take GRACE_DAYS (early flights, late uploads from the way home),
and nothing can be added before the trip is about to start.
"""

import io
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from PIL import Image
from PIL.ExifTags import TAGS

import backend.services.image_privacy  # noqa: F401  (registers the HEIC opener)

GRACE_DAYS = 3


def _as_date(value) -> date:
    return value.date() if isinstance(value, datetime) else value


def _fmt(value: date) -> str:
    return f"{value.day} {value.strftime('%b %Y')}"


def trip_window(start, end) -> tuple[date, date]:
    """First and last day a photo may be taken for a trip running start..end."""
    return _as_date(start) - timedelta(days=GRACE_DAYS), _as_date(end) + timedelta(days=GRACE_DAYS)


def not_open_yet(start, end, today: Optional[date] = None) -> Optional[str]:
    """Why photos can't be added yet, or None once the trip is close enough to start."""
    opens, _ = trip_window(start, end)
    today = today or datetime.now(timezone.utc).date()
    if today < opens:
        return (
            f"This trip hasn't started yet. You can add photos from {_fmt(opens)}, "
            f"{GRACE_DAYS} days before it begins."
        )
    return None


def exif_date_taken(image: Image.Image) -> Optional[datetime]:
    """DateTimeOriginal (or DateTime) from a photo's EXIF, as the camera's local time."""
    try:
        exif = image.getexif()
    except Exception:
        return None
    values = {TAGS.get(k, k): v for k, v in exif.items()}
    values.update({TAGS.get(k, k): v for k, v in exif.get_ifd(0x8769).items()})  # Exif IFD
    raw = values.get("DateTimeOriginal") or values.get("DateTime")
    if not raw:
        return None
    try:
        return datetime.strptime(str(raw).strip("\x00 "), "%Y:%m:%d %H:%M:%S")
    except (ValueError, TypeError):
        return None


def date_taken_from_bytes(data: bytes) -> Optional[datetime]:
    try:
        return exif_date_taken(Image.open(io.BytesIO(data)))
    except Exception:
        return None


def taken_outside_trip(taken: Optional[datetime], start, end) -> Optional[str]:
    """Why a photo taken at `taken` doesn't belong to the trip, or None if it does."""
    if taken is None:
        return None
    first, last = trip_window(start, end)
    day = taken.date()
    if first <= day <= last:
        return None
    return (
        f"This photo was taken on {_fmt(day)}, but the trip runs "
        f"{_fmt(_as_date(start))} to {_fmt(_as_date(end))}. Add a photo taken during the trip."
    )
