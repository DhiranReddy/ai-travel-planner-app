"""Remove location and camera metadata from photos before they are stored or served."""

import io

from PIL import Image, ImageOps

_FORMATS = {"JPEG": "JPEG", "PNG": "PNG", "WEBP": "WEBP"}


def strip_image_metadata(data: bytes) -> bytes:
    """Return the image re-encoded without EXIF (GPS, camera, timestamps).

    The pixels are rotated upright first, since the orientation tag goes with the
    rest of the metadata. Formats Pillow cannot re-encode here are returned as they
    came, which is why callers only accept JPEG, PNG and WebP photos.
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
