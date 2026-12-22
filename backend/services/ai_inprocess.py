"""Run the AI service (ai-model/) inside the API process.

On Render's free plan every service shares 750 instance hours a month, so the API and the AI
service only fit awake around the clock as one service. Requests still go through the AI app's
own routes and token check, but over an in-memory ASGI transport, so nothing is exposed publicly.
"""

import importlib.util
import os
import secrets
import sys
import threading
from pathlib import Path

import httpx

# backend/services/ai_inprocess.py -> repo root (or /app in the Docker image)
DEFAULT_AI_DIR = Path(__file__).resolve().parents[2] / "ai-model"

_lock = threading.Lock()
_transport: httpx.ASGITransport | None = None


def enabled(url: str | None) -> bool:
    """In-process unless AI_MODEL_URL names a separate AI service."""
    return (url or "").strip().lower() in {"", "inprocess"}


def _load_app():
    ai_dir = Path(os.getenv("AI_MODEL_DIR") or DEFAULT_AI_DIR)
    if not (ai_dir / "main.py").is_file():
        raise RuntimeError(f"AI service code not found in {ai_dir}; set AI_MODEL_URL or AI_MODEL_DIR")
    # Both sides read the token from the environment, so a generated one is enough here.
    if not os.getenv("AI_SERVICE_TOKEN"):
        os.environ["AI_SERVICE_TOKEN"] = secrets.token_urlsafe(32)
    # ai-model imports its helpers as the top-level package `services`; the API's own code is
    # always imported as `backend.services`, so the two never clash.
    if str(ai_dir) not in sys.path:
        sys.path.insert(0, str(ai_dir))
    spec = importlib.util.spec_from_file_location("wandrai_ai_service", ai_dir / "main.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module.app


def transport() -> httpx.ASGITransport:
    """The AI app behind an in-memory transport, loaded on first use."""
    global _transport
    if _transport is None:
        with _lock:
            if _transport is None:
                _transport = httpx.ASGITransport(app=_load_app())
    return _transport
