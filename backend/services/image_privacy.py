"""Remove location and camera metadata from photos before they are stored or served."""

import io

from PIL import Image, ImageOps

try:  # iPhone photos are HEIC; this teaches Pillow to open them.
    from pillow_heif import register_heif_opener

    register_heif_opener()
    HEIF_SUPPORTED = True
except ImportError:  # pragma: no cover - the dependency is in requirements.txt
    HEIF_SUPPORTED = False

# Format Pillow decodes -> format we store. Browsers other than Safari cannot show HEIC,
# so those photos are saved as JPEG.
_FORMATS = {"JPEG": "JPEG", "MPO": "JPEG", "PNG": "PNG", "WEBP": "WEBP", "HEIF": "JPEG"}
HEIC_MIME_TYPES = {"image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"}


def is_jpeg(data: bytes) -> bool:
    return data[:3] == b"\xff\xd8\xff"


def strip_image_metadata(data: bytes) -> bytes:
    """Return the image re-encoded without EXIF (GPS, camera, timestamps).

    The pixels are rotated upright first, since the orientation tag goes with the
    rest of the metadata. HEIC/HEIF comes back as JPEG. Formats Pillow cannot
    re-encode here are returned as they came, which is why callers only accept
    JPEG, PNG, WebP and HEIC photos (and check HEIC really became JPEG).
    """
    try:
        image = Image.open(io.BytesIO(data))
        fmt = _FORMATS.get(image.format or "")
        if not fmt:
            return data
        upright = ImageOps.exif_transpose(image)
        out = io.BytesIO()
        if fmt == "JPEG":
            upright.convert("RGB").save(out, "JPEG", quality=90, optimize=True)
        else:
            upright.save(out, fmt)
        return out.getvalue()
    except Exception:
        return data
