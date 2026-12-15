from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from bson import ObjectId
from fastapi import HTTPException

from backend.routers import trip as trip_router
from backend.services.share_service import (
    apply_share_settings,
    sanitize_share_settings,
    verify_share_password,
)


def test_share_password_is_hashed_and_never_returned():
    settings, password_hash = apply_share_settings(
        {"allow_viewing": True, "requires_password": True, "password": "legacy-secret"},
        None,
        {},
    )

    assert password_hash != "legacy-secret"
    assert verify_share_password("legacy-secret", password_hash)
    assert not verify_share_password("wrong-secret", password_hash)
    assert sanitize_share_settings(settings) == {
        "allow_viewing": True,
        "allow_downloading": False,
        "requires_password": True,
    }


def test_password_protection_requires_a_password():
    with pytest.raises(ValueError, match="Set a share password"):
        apply_share_settings({}, None, {"requires_password": True})


def test_disabling_password_protection_clears_hash():
    settings, password_hash = apply_share_settings(
        {"allow_viewing": True, "requires_password": True},
        "existing-hash",
        {"requires_password": False},
    )

    assert settings["requires_password"] is False
    assert password_hash is None


@pytest.mark.asyncio
async def test_creating_unlisted_link_does_not_publish_to_explore():
    trip_id = ObjectId()
    trip = SimpleNamespace(
        id=trip_id,
        owner_id="user-1",
        share_token=None,
        share_settings={"allow_viewing": True},
        share_password_hash=None,
        is_public=False,
        save=AsyncMock(),
    )
    owner = SimpleNamespace(id="user-1", email="owner@example.test")

    with patch.object(trip_router.Trip, "get", new=AsyncMock(return_value=trip)):
        response = await trip_router.generate_share_link(str(trip_id), None, owner)

    assert response["share_enabled"] is True
    assert response["is_public"] is False
    assert trip.is_public is False
    assert trip.share_token
    trip.save.assert_awaited_once()


@pytest.mark.asyncio
async def test_revoking_link_does_not_unpublish_explore_listing():
    trip_id = ObjectId()
    trip = SimpleNamespace(
        id=trip_id,
        owner_id="user-1",
        share_token="one-time-token",
        share_password_hash="existing-hash",
        is_public=True,
        save=AsyncMock(),
    )
    owner = SimpleNamespace(id="user-1", email="owner@example.test")

    with patch.object(trip_router.Trip, "get", new=AsyncMock(return_value=trip)):
        await trip_router.revoke_share_link(str(trip_id), owner)

    assert trip.share_token is None
    assert trip.share_password_hash is None
    assert trip.is_public is True
    trip.save.assert_awaited_once()


@pytest.mark.asyncio
async def test_shared_link_requires_password_and_returns_itinerary_after_access():
    password_hash = ""
    _, password_hash = apply_share_settings({}, None, {"requires_password": True, "password": "strong-link-password"})
    trip = SimpleNamespace(
        id=ObjectId(),
        name="Test trip",
        start_date=None,
        end_date=None,
        destinations=["Oslo"],
        description=None,
        budget=None,
        is_public=False,
        share_settings={"allow_viewing": True, "requires_password": True, "password": None},
        share_password_hash=password_hash,
    )
    itinerary = SimpleNamespace(daily_schedule=[{"day": 1, "theme": "City"}])

    with patch.object(trip_router.Trip, "find_one", new=AsyncMock(return_value=trip)) as find_trip:
        with pytest.raises(HTTPException) as denied:
            await trip_router._get_shared_trip_payload("capability-token")
        assert denied.value.status_code == 428
        find_trip.assert_awaited_with({"share_token": "capability-token"})

    with patch.object(trip_router.Trip, "find_one", new=AsyncMock(return_value=trip)):
        with patch.object(trip_router, "_latest_itinerary", new=AsyncMock(return_value=itinerary)), patch.object(trip_router, "_owner_currency", new=AsyncMock(return_value="EUR")):
            payload = await trip_router._get_shared_trip_payload("capability-token", "strong-link-password")
        with patch.object(trip_router, "_latest_itinerary", new=AsyncMock(return_value=itinerary)), patch.object(trip_router, "_owner_currency", new=AsyncMock(return_value="EUR")):
            with pytest.raises(HTTPException) as denied:
                await trip_router._get_shared_trip_payload("capability-token", "incorrect-password")
            assert denied.value.status_code == 400

    assert payload["name"] == "Test trip"
    assert payload["daily_schedule"] == itinerary.daily_schedule
    assert "share_password_hash" not in payload
    assert "password" not in payload["share_settings"]


@pytest.mark.asyncio
async def test_shared_link_obeys_allow_viewing_setting():
    trip = SimpleNamespace(share_settings={"allow_viewing": False})
    with patch.object(trip_router.Trip, "find_one", new=AsyncMock(return_value=trip)):
        with pytest.raises(HTTPException) as denied:
            await trip_router._get_shared_trip_payload("capability-token")
    assert denied.value.status_code == 403
