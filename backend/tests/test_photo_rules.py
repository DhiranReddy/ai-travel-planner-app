import io
from datetime import date, datetime

from PIL import Image

from backend.services.photo_rules import (
    date_taken_from_bytes,
    not_open_yet,
    taken_outside_trip,
    trip_window,
)

START, END = date(2027, 5, 14), date(2027, 5, 20)


def test_window_has_three_grace_days_each_side():
    assert trip_window(START, END) == (date(2027, 5, 11), date(2027, 5, 23))


def test_future_trip_is_closed_until_three_days_before():
    assert "11 May 2027" in not_open_yet(START, END, today=date(2027, 5, 10))
    assert not_open_yet(START, END, today=date(2027, 5, 11)) is None
    assert not_open_yet(START, END, today=date(2027, 6, 30)) is None


def test_photo_from_an_old_trip_is_refused():
    message = taken_outside_trip(datetime(2024, 8, 2, 9, 0), START, END)
    assert "2 Aug 2024" in message and "14 May 2027" in message


def test_photo_inside_window_is_accepted_and_undated_is_left_to_caller():
    assert taken_outside_trip(datetime(2027, 5, 21, 23, 59), START, END) is None
    assert taken_outside_trip(datetime(2027, 5, 23, 8, 0), START, END) is None
    assert taken_outside_trip(None, START, END) is None


def test_date_taken_read_from_exif_ifd():
    image = Image.new("RGB", (8, 8), "navy")
    exif = Image.Exif()
    exif.get_ifd(0x8769)[0x9003] = "2027:05:15 10:30:00"  # DateTimeOriginal
    out = io.BytesIO()
    image.save(out, "JPEG", exif=exif.tobytes())
    assert date_taken_from_bytes(out.getvalue()) == datetime(2027, 5, 15, 10, 30)
    assert date_taken_from_bytes(b"not an image") is None
