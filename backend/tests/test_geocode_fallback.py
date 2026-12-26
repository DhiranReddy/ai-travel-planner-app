"""Geocoding: a rejected Google key is noticed once, Nominatim gets cleaned queries, results are cached."""

import asyncio

import httpx

from unittest.mock import AsyncMock, patch

import pytest

from backend.routers import maps


@pytest.mark.asyncio
async def test_denied_google_key_falls_back_once_and_caches():
    maps._GEOCODE_CACHE.clear()
    maps._google_disabled_reason = None
    denied = AsyncMock(return_value={"status": "REQUEST_DENIED", "error_message": "The provided API key is invalid."})
    nominatim = AsyncMock(side_effect=[(None, None), (41.14, -8.61), (41.15, -8.61)])

    with patch.object(maps.google_maps, "geocode_address", denied), patch.object(maps, "_nominatim", nominatim):
        name = "Café Majestic Rua Santa Catarina 112, 4050-178 Porto, Portugal"
        assert await maps._geocode_with_fallback(name, "Porto, Portugal") == (41.14, -8.61)
        assert await maps._geocode_with_fallback(name, "Porto, Portugal") == (41.14, -8.61)  # cached
        assert await maps._geocode_with_fallback("Torre dos Clérigos", "Porto, Portugal") == (41.15, -8.61)

    assert denied.await_count == 1  # Google is not retried after REQUEST_DENIED
    queries = [call.args[0] for call in nominatim.await_args_list]
    # The city-qualified venue goes first so a bare name cannot match a namesake abroad.
    assert queries[0] == "Café Majestic, Porto, Portugal"
    assert queries[1] == "Café Majestic Rua Santa Catarina 112, Porto, Portugal"
    maps._google_disabled_reason = None


@pytest.mark.asyncio
async def test_failed_lookup_is_not_cached():
    maps._GEOCODE_CACHE.clear()
    maps._google_disabled_reason = "test: google off"
    nominatim = AsyncMock(side_effect=[None, None, (17.36, 78.47)])  # outage twice, then found

    with patch.object(maps, "_nominatim", nominatim):
        assert await maps._geocode_with_fallback("Charminar", "Hyderabad") == (None, None)
        assert await maps._geocode_with_fallback("Charminar", "Hyderabad") == (17.36, 78.47)
    maps._google_disabled_reason = None


def test_distance_km_separates_nearby_from_namesakes_abroad():
    lisbon = (38.72, -9.14)
    sintra = (38.80, -9.38)
    rio = (-22.91, -43.17)
    assert maps._distance_km(lisbon, sintra) < 30
    assert maps._distance_km(lisbon, rio) > maps._MAX_PIN_DISTANCE_KM



class _Resp:
    def __init__(self, status, body):
        self.status_code, self._body = status, body

    def raise_for_status(self):
        if self.status_code >= 400:
            raise httpx.HTTPStatusError("blocked", request=httpx.Request("GET", "x"), response=httpx.Response(self.status_code))

    def json(self):
        return self._body


PHOTON = {"features": [{"geometry": {"coordinates": [77.06, 10.08]},
                        "properties": {"name": "Munnar", "state": "Kerala", "country": "India", "countrycode": "IN"}}]}


def test_blocked_nominatim_falls_back_to_photon(monkeypatch):
    calls = []

    class Client:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def get(self, url, **kwargs):
            calls.append(url)
            return _Resp(629, None) if "nominatim" in url else _Resp(200, PHOTON)

    monkeypatch.setattr(maps.httpx, "AsyncClient", Client)
    monkeypatch.setattr(maps, "_nominatim_blocked_until", 0.0)
    monkeypatch.setattr(maps, "_nominatim_last", 0.0)

    rows = asyncio.run(maps.nominatim_search({"q": "Munnar", "limit": 1}))
    assert rows[0]["lat"] == "10.08" and rows[0]["address"]["country_code"] == "in"
    asyncio.run(maps.nominatim_search({"q": "Munnar", "limit": 1}))
    # The second lookup skips the host that just refused us.
    assert sum("nominatim" in u for u in calls) == 1 and sum("photon" in u for u in calls) == 2


def test_empty_nominatim_answer_asks_photon(monkeypatch):
    class Client:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def get(self, url, **kwargs):
            return _Resp(200, []) if "nominatim" in url else _Resp(200, PHOTON)

    monkeypatch.setattr(maps.httpx, "AsyncClient", Client)
    monkeypatch.setattr(maps, "_nominatim_blocked_until", 0.0)
    monkeypatch.setattr(maps, "_nominatim_last", 0.0)
    rows = asyncio.run(maps.nominatim_search({"q": "Attukal Waterfalls", "limit": 1}))
    assert rows and rows[0]["name"] == "Munnar"
    assert maps._nominatim_blocked_until == 0.0  # an empty answer is not a refusal
