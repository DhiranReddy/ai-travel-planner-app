"""Shared-trip password checks are throttled so passwords can't be brute-forced."""

from unittest.mock import AsyncMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from backend.routers import trip as trip_router
from backend.utils.rate_limiter import limiter


def test_share_password_attempts_are_rate_limited():
    app = FastAPI()
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    app.include_router(trip_router.router, prefix="/trips")
    client = TestClient(app)

    with patch.object(trip_router.Trip, "find_one", new=AsyncMock(return_value=None)):
        codes = [
            client.post("/trips/shared/tok/access", json={"password": "guess"}).status_code
            for _ in range(6)
        ]

    assert codes[:5] == [404] * 5
    assert codes[5] == 429
