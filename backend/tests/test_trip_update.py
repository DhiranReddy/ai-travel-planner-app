"""Editing a trip maps the form's single destination onto the stored list, and same-day trips are valid."""

from datetime import date, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from bson import ObjectId

from backend.routers import trip as trip_router
from backend.schemas.trip import CreateTripRequest, UpdateTripRequest


@pytest.mark.asyncio
async def test_update_maps_destination_and_allows_same_day():
    trip_id = str(ObjectId())
    trip = SimpleNamespace(
        id=trip_id, owner_id="owner", is_public=False, destinations=["Porto"],
        start_date=datetime(2027, 6, 4), end_date=datetime(2027, 6, 6), save=AsyncMock(),
    )
    trip.to_dict = lambda: {"destinations": trip.destinations, "end_date": trip.end_date}
    user = SimpleNamespace(id="owner", email="o@example.test")
    body = UpdateTripRequest(name="Porto again", destination=" Lisbon ", end_date=date(2027, 6, 4))

    with patch.object(trip_router.Trip, "get", AsyncMock(return_value=trip)), \
            patch.object(trip_router, "_unknown_places", AsyncMock(return_value=[])):
        result = await trip_router.update_trip(trip_id, body, user)

    assert result["destinations"] == ["Lisbon"]
    assert not hasattr(trip, "destination")
    assert result["end_date"] == datetime(2027, 6, 4)  # stored as datetime, like create


def test_same_day_trip_can_be_created():
    req = CreateTripRequest(name="Day trip", destination="Sintra", start_date=date(2027, 6, 4), end_date=date(2027, 6, 4))
    assert req.end_date == req.start_date


@pytest.mark.asyncio
async def test_new_trip_rejects_past_start_and_unknown_place():
    from fastapi import HTTPException
    from datetime import timedelta

    with pytest.raises(HTTPException) as past:
        await trip_router._check_new_trip_inputs(["Porto"], date.today() - timedelta(days=10))
    assert "today" in past.value.detail

    with patch.object(trip_router, "_unknown_places", AsyncMock(return_value=["asdfqwer"])):
        with pytest.raises(HTTPException) as unknown:
            await trip_router._check_new_trip_inputs(["asdfqwer"], date.today() + timedelta(days=5))
    assert "asdfqwer" in unknown.value.detail
