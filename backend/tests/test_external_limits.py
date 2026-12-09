"""Provider-facing routes reject oversized work and share a user quota."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from backend.dependencies.auth import get_current_user
from backend.routers import external
from backend.utils.rate_limiter import limiter
from backend.services.external_api_service import GoogleMapsService


def _client() -> TestClient:
    app = FastAPI()
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    app.include_router(external.router, prefix="/external")

    async def authenticated_user(request: Request):
        user = SimpleNamespace(id=request.headers.get("x-test-user"), email="test@example.test")
        request.state.user = user
        return user

    app.dependency_overrides[get_current_user] = authenticated_user
    return TestClient(app)


def test_external_matrix_rejects_oversized_provider_request():
    client = _client()
    response = client.post(
        "/external/maps/distance-matrix",
        json={"origins": ["A"] * 11, "destinations": ["B"]},
        headers={"x-test-user": str(uuid4())},
    )

    assert response.status_code == 422


def test_external_provider_quota_is_shared_per_user():
    client = _client()
    first_user = str(uuid4())
    second_user = str(uuid4())
    with patch.object(external.google_maps, "geocode_address", new=AsyncMock(return_value={"lat": 1})):
        with patch.object(external.google_maps, "reverse_geocode", new=AsyncMock(return_value={"address": "Paris"})):
            for _ in range(19):
                response = client.get("/external/maps/geocode?address=Paris", headers={"x-test-user": first_user})
                assert response.status_code == 200

            response = client.get("/external/maps/reverse-geocode?lat=1&lng=2", headers={"x-test-user": first_user})
            assert response.status_code == 200

            response = client.get("/external/maps/geocode?address=Paris", headers={"x-test-user": first_user})
            assert response.status_code == 429

            response = client.get("/external/maps/geocode?address=Paris", headers={"x-test-user": second_user})
            assert response.status_code == 200


@pytest.mark.asyncio
async def test_missing_maps_key_cannot_return_invented_distances_or_places():
    maps = GoogleMapsService()
    maps.api_key = ""

    with pytest.raises(ValueError, match="API key not configured"):
        await maps.get_distance_matrix(["Paris"], ["Lyon"])
    with pytest.raises(ValueError, match="API key not configured"):
        await maps.search_places("museum")
