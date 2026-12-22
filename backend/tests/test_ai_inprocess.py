"""The AI service runs inside the API when AI_MODEL_URL is unset."""

import asyncio

import pytest

from backend.services import ai_inprocess
from backend.services.ai_client import AIModelClient


@pytest.mark.parametrize("url, expected", [
    (None, True),
    ("", True),
    ("  inprocess ", True),
    ("http://localhost:8001", False),
    ("https://wandrai-ai.onrender.com", False),
])
def test_mode_follows_ai_model_url(url, expected):
    assert ai_inprocess.enabled(url) is expected


def in_process_client() -> AIModelClient:
    client = AIModelClient()
    client.in_process = True
    client.base_url = "http://ai.internal"
    return client


def test_in_process_calls_reach_the_ai_app():
    client = in_process_client()

    async def run():
        # 200 with a model key, 503 without one: either way the AI app answered.
        health = await client.health()
        async with client.client() as http:
            ok = await http.post("/api/preprocess", headers=client.headers, json={"responses": [
                {"participantId": "p1", "answers": [{"question": "Pace", "value": "Relaxed"}]},
            ]})
            refused = await http.post("/api/preprocess", headers={"X-Service-Token": "wrong"},
                                      json={"responses": []})
        return health, ok, refused

    health, ok, refused = asyncio.run(run())
    assert health.status_code in (200, 503)
    assert "model" in health.json() or "detail" in health.json()
    assert ok.status_code == 200
    assert refused.status_code == 401  # the AI app's own token check still applies


def test_in_process_never_needs_waking():
    client = in_process_client()
    assert client.warm_up() is False
    assert client.waking is False
