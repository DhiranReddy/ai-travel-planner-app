from datetime import date, datetime

from backend.models.trip import TripStatus, status_for_dates

TODAY = date(2026, 12, 26)


def test_ended_trip_reads_completed():
    assert status_for_dates(TripStatus.PLANNING, datetime(2026, 12, 25), TODAY) == TripStatus.COMPLETED
    assert status_for_dates(TripStatus.CONFIRMED, datetime(2026, 1, 1), TODAY) == TripStatus.COMPLETED


def test_trip_not_ended_cannot_be_completed():
    assert status_for_dates(TripStatus.COMPLETED, datetime(2026, 12, 27), TODAY) == TripStatus.PLANNING
    assert status_for_dates(TripStatus.CONFIRMED, datetime(2026, 12, 26), TODAY) == TripStatus.CONFIRMED


def test_cancelled_always_stands():
    assert status_for_dates(TripStatus.CANCELLED, datetime(2026, 1, 1), TODAY) == TripStatus.CANCELLED
