"""Checks for fixes from the December 2026 code review that need no database."""

from backend.models.trip import Trip
from backend.schemas.user import UserLogin
from backend.services.calendar_export_service import CalendarExportService
from backend.services.email_service import _h
from backend.utils.validators import drop_required_nulls


def test_update_nulls_only_clear_optional_fields():
    kept = drop_required_nulls(Trip, {"name": None, "is_public": None, "budget": None, "description": None})
    assert kept == {"budget": None, "description": None}


def test_emails_are_lowercased():
    assert UserLogin(email="Alice.Smith@Gmail.COM", password="x").email == "alice.smith@gmail.com"


def test_email_html_escapes_user_text():
    assert _h('<a href="https://evil">Verify</a>') == "&lt;a href=&quot;https://evil&quot;&gt;Verify&lt;/a&gt;"


def test_ical_export_reads_stored_schedule_with_unique_uids():
    ics = CalendarExportService.generate_ical("Tokyo", {
        "id": "it1",
        "daily_schedule": [{"day": 1, "date": "2027-05-01", "activities": [
            {"time": "09:00", "activity": "Senso-ji"},
            {"time": "09:00", "activity": "Market"},
            {"activity": "Free afternoon"},
        ]}],
    })
    uids = [line for line in ics.splitlines() if line.startswith("UID")]
    assert ics.count("BEGIN:VEVENT") == 3  # the day plus two timed activities
    assert len(set(uids)) == len(uids)
    assert all("it1" in uid for uid in uids)
