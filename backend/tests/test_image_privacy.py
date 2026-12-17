import io

from PIL import Image

from backend.services.image_privacy import strip_image_metadata


def _jpeg_with_gps() -> bytes:
    image = Image.new("RGB", (8, 8), "green")
    exif = Image.Exif()
    exif[0x8825] = {1: "N", 2: (38.0, 42.0, 0.0), 3: "W", 4: (9.0, 8.0, 0.0)}  # GPSInfo
    exif[0x0110] = "Test camera"  # Model
    out = io.BytesIO()
    image.save(out, "JPEG", exif=exif)
    return out.getvalue()


def test_gps_and_camera_metadata_are_removed():
    original = _jpeg_with_gps()
    assert Image.open(io.BytesIO(original)).getexif()
    cleaned = strip_image_metadata(original)
    assert not Image.open(io.BytesIO(cleaned)).getexif()


def test_non_images_pass_through():
    assert strip_image_metadata(b"not an image") == b"not an image"
