from backend.utils import error_tracking


def test_off_without_dsn(monkeypatch):
    monkeypatch.delenv("SENTRY_DSN", raising=False)
    assert error_tracking.init_error_tracking() is False


def test_scrub_removes_credentials_and_bodies():
    event = {
        "request": {
            "headers": {"Authorization": "Bearer abc", "Cookie": "s=1", "User-Agent": "x"},
            "cookies": {"s": "1"},
            "data": {"password": "pw"},
            "query_string": "token=secret",
        }
    }
    out = error_tracking.scrub_event(event)
    req = out["request"]
    assert req["headers"]["Authorization"] == "[removed]"
    assert req["headers"]["Cookie"] == "[removed]"
    assert req["headers"]["User-Agent"] == "x"
    assert "cookies" not in req and "data" not in req
    assert req["query_string"] == "[removed]"


def test_scrub_handles_events_without_request():
    assert error_tracking.scrub_event({"message": "boom"}) == {"message": "boom"}
