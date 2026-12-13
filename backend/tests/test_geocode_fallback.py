"""Geocoding: a rejected Google key is noticed once, Nominatim gets cleaned queries, results are cached."""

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
    assert queries[0] == "Café Majestic Rua Santa Catarina 112, Porto, Portugal"
    assert queries[1] == "Café Majestic, Porto, Portugal"
    maps._google_disabled_reason = None
