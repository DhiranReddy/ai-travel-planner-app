import pytest

from backend.utils.config import Config

GOOD_SECRET = "x" * 48


@pytest.fixture
def production(monkeypatch):
    monkeypatch.setattr(Config, "NODE_ENV", "production")
    monkeypatch.setattr(Config, "JWT_SECRET_KEY", GOOD_SECRET)
    monkeypatch.setattr(Config, "AI_SERVICE_TOKEN", GOOD_SECRET)
    monkeypatch.setattr(Config, "FRONTEND_URL", "https://app.example.com")
    monkeypatch.setattr(Config, "CORS_ORIGINS", [])
    monkeypatch.setattr(Config, "SMTP_USERNAME", "mailer")
    monkeypatch.setattr(Config, "SMTP_PASSWORD", "secret")
    monkeypatch.setattr(Config, "STORAGE_BACKEND", "local")
    return monkeypatch


def test_valid_production_config_passes(production):
    Config.validate()


@pytest.mark.parametrize("name", ["JWT_SECRET_KEY", "AI_SERVICE_TOKEN"])
def test_example_placeholder_secret_is_rejected(production, name):
    production.setattr(Config, name, "replace-with-a-random-secret-at-least-32-characters-long")
    with pytest.raises(ValueError, match="placeholder"):
        Config.validate()


def test_plain_http_frontend_is_rejected(production):
    production.setattr(Config, "FRONTEND_URL", "http://app.example.com")
    with pytest.raises(ValueError, match="https"):
        Config.validate()


def test_production_cors_only_allows_configured_origins(production):
    production.setattr(Config, "CORS_ORIGINS", ["https://staging.example.com"])
    assert Config.cors_origins() == ["https://app.example.com", "https://staging.example.com"]


def test_development_cors_allows_local_clients(monkeypatch):
    monkeypatch.setattr(Config, "NODE_ENV", "development")
    monkeypatch.setattr(Config, "CORS_ORIGINS", [])
    assert "http://localhost:3001" in Config.cors_origins()



def test_validation_errors_are_readable():
    from backend.main import _readable_validation_errors
    errors = [
        {"loc": ("body", "password"), "type": "value_error", "msg": "Value error, Password must contain a digit"},
        {"loc": ("body", "name"), "type": "string_too_short", "msg": "String should have at least 2 characters",
         "ctx": {"min_length": 2}},
    ]
    assert _readable_validation_errors(errors) == (
        "Password must contain a digit. Name needs at least 2 characters."
    )
    split = [{"loc": ("body", "split_between", 0, "amount"), "type": "greater_than", "msg": "x", "ctx": {"gt": 0}}]
    assert _readable_validation_errors(split) == "Split amount must be more than 0."
