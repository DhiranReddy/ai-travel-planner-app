import asyncio
from datetime import datetime, timedelta

from backend.models.user import Hometown
from backend.services import hometown as rules

PUNE = Hometown(label="Pune, India", city="Pune", country="India", country_code="IN",
                latitude=18.5204, longitude=73.8567)


def test_resolve_place_reads_city_and_country():
    async def search(params):
        assert params["addressdetails"] == 1
        return [{"lat": "18.52", "lon": "73.85", "address": {"city": "Pune", "country": "India", "country_code": "in"}}]

    home = asyncio.run(rules.resolve_place("pune", search))
    assert (home.label, home.country_code, home.verified) == ("Pune, India", "IN", False)


def test_resolve_place_not_found_vs_lookup_down():
    async def nothing(params):
        return []

    async def down(params):
        return None

    assert asyncio.run(rules.resolve_place("Nowhereville", nothing)) is None
    kept = asyncio.run(rules.resolve_place("Pune, India", down))
    assert (kept.city, kept.country, kept.latitude) == ("Pune", "India", None)


def test_near_home_check():
    assert rules.check_near_home(PUNE, (18.60, 73.75)) is None  # Pimpri-Chinchwad side
    message = rules.check_near_home(PUNE, (19.076, 72.8777))  # Mumbai, ~120 km
    assert "km from Pune, India" in message
    unplaced = Hometown(label="Pune")
    assert "couldn't place" in rules.check_near_home(unplaced, (18.5, 73.8))


def test_old_selfie_is_refused():
    now = datetime(2026, 12, 19, 12, 0)
    assert rules.selfie_too_old(now - timedelta(days=3), now)
    assert not rules.selfie_too_old(now - timedelta(hours=5), now)
    assert not rules.selfie_too_old(None, now)


def test_home_stamps_and_country():
    assert rules.is_home_stamp(PUNE, "Pune", None, None)
    assert rules.is_home_stamp(PUNE, "Hinjawadi", 18.59, 73.74)
    assert not rules.is_home_stamp(PUNE, "Goa", 15.49, 73.82)
    assert not rules.is_home_stamp(None, "Pune", 18.52, 73.85)
    assert rules.is_home_country(PUNE, "india")
    assert not rules.is_home_country(PUNE, "Portugal")


def test_new_accounts_in_india_default_to_rupees():
    assert rules.home_currency(PUNE) == "INR"
    assert rules.home_currency(Hometown(label="Austin, United States", city="Austin", country="United States", country_code="US")) == "USD"
    assert rules.home_currency(None) == "USD"
