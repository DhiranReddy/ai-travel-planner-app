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


def _client(handler):
    class Client:
        def __init__(self, *a, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def get(self, url, **kwargs): return handler(url)
    return Client


def _reset(monkeypatch, handler):
    monkeypatch.setattr(maps.httpx, "AsyncClient", _client(handler))
    monkeypatch.setattr(maps, "_photon_down_until", 0.0)
    monkeypatch.setattr(maps, "_nominatim_last", 0.0)


def test_refused_or_empty_nominatim_asks_photon(monkeypatch):
    calls = []

    def handler(url):
        calls.append(url)
        if "nominatim" in url:
            return _Resp(629, None) if len(calls) == 1 else _Resp(200, [])
        return _Resp(200, PHOTON)

    _reset(monkeypatch, handler)
    rows = asyncio.run(maps.nominatim_search({"q": "Munnar", "limit": 1}))
    assert rows[0]["lat"] == "10.08" and rows[0]["address"]["country_code"] == "in"
    assert asyncio.run(maps.nominatim_search({"q": "Attukal Waterfalls", "limit": 1}))[0]["name"] == "Munnar"
    # Nominatim is asked every time: its refusals come and go.
    assert sum("nominatim" in u for u in calls) == 2 and sum("photon" in u for u in calls) == 2


def test_unreachable_photon_is_skipped_for_a_while(monkeypatch):
    calls = []

    def handler(url):
        calls.append(url)
        if "photon" in url:
            raise httpx.ConnectError("All connection attempts failed")
        return _Resp(200, [])

    _reset(monkeypatch, handler)
    assert asyncio.run(maps.nominatim_search({"q": "Nowhere", "limit": 1})) == []
    assert asyncio.run(maps.nominatim_search({"q": "Nowhere", "limit": 1})) == []
    assert sum("photon" in u for u in calls) == 1
