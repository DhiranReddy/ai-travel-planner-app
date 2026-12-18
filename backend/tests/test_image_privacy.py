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


def _heic_with_gps() -> bytes:
    import pillow_heif  # noqa: F401  (registered by backend.services.image_privacy)

    image = Image.new("RGB", (16, 16), "teal")
    exif = Image.Exif()
    exif[0x8825] = {1: "N", 2: (38.0, 42.0, 0.0), 3: "W", 4: (9.0, 8.0, 0.0)}  # GPSInfo
    exif.get_ifd(0x8769)[0x9003] = "2026:05:15 10:30:00"  # DateTimeOriginal
    out = io.BytesIO()
    image.save(out, "HEIF", exif=exif.tobytes())
    return out.getvalue()


def test_heic_photo_is_stored_as_jpeg_without_metadata():
    from backend.services.image_privacy import is_jpeg

    original = _heic_with_gps()
    assert Image.open(io.BytesIO(original)).format == "HEIF"
    cleaned = strip_image_metadata(original)
    assert is_jpeg(cleaned)
    assert not Image.open(io.BytesIO(cleaned)).getexif()


def test_heic_photo_location_and_date_are_read_for_stamps():
    from backend.routers.passport import _extract_date_taken, _extract_gps_coordinates

    image = Image.open(io.BytesIO(_heic_with_gps()))
    lat, lon = _extract_gps_coordinates(image)
    assert round(lat, 2) == 38.7 and round(lon, 2) == -9.13
    assert _extract_date_taken(image).isoformat() == "2026-05-15T10:30:00"


def test_jpeg_photo_location_is_still_read_for_stamps():
    from backend.routers.passport import _extract_gps_coordinates

    lat, lon = _extract_gps_coordinates(Image.open(io.BytesIO(_jpeg_with_gps())))
    assert round(lat, 2) == 38.7 and round(lon, 2) == -9.13
