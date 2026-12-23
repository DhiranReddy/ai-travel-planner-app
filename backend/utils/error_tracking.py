"""Error reporting to Sentry. Off unless SENTRY_DSN is set, so local runs and tests send nothing."""

import os

from backend.utils.config import config
from backend.utils.logging_config import logger

# Request parts that can carry a session, a password or a share-link secret.
_SECRET_HEADERS = {"authorization", "cookie", "set-cookie", "x-share-password", "x-api-key"}


def scrub_event(event, _hint=None):
    """Strip credentials and request bodies before an event leaves the server."""
    request = event.get("request") or {}
    headers = request.get("headers")
    if isinstance(headers, dict):
        for name in list(headers):
            if name.lower() in _SECRET_HEADERS:
                headers[name] = "[removed]"
    request.pop("cookies", None)
    request.pop("data", None)
    if "query_string" in request:
        request["query_string"] = "[removed]"
    return event


def init_error_tracking() -> bool:
    dsn = os.getenv("SENTRY_DSN", "").strip()
    if not dsn:
        return False
    import sentry_sdk

    try:
        traces = float(os.getenv("SENTRY_TRACES_SAMPLE_RATE") or 0)
    except ValueError:
        traces = 0.0
    sentry_sdk.init(
        dsn=dsn,
        environment="production" if config.is_production() else "development",
        release=os.getenv("RENDER_GIT_COMMIT") or None,
        send_default_pii=False,
        traces_sample_rate=traces,
        before_send=scrub_event,
    )
    logger.info("Error tracking is on")
    return True
