"""Google sign-in through the shared auth service: only tokens it signed for WandrAI are trusted."""
import asyncio
import json
import time

import httpx
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from jose import jwk, jwt

from backend.services import auth_hub
from backend.utils.config import config

KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
PEM = KEY.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
PUBLIC = jwk.construct(KEY.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo), "RS256").to_dict()
JWKS = {"keys": [{**PUBLIC, "kid": "k1", "alg": "RS256", "use": "sig"}]}


def token(**over):
    claims = {"sub": "u-1", "aud": config.AUTH_PROJECT_ID, "iss": config.AUTH_SERVICE_URL, "email": "Asha@Example.com",
              "email_verified": True, "name": "Asha", "exp": int(time.time()) + 600, **over}
    return jwt.encode(claims, PEM, algorithm="RS256", headers={"kid": "k1"})


def run(access_token, exchange_status=200, monkeypatch=None):
    calls = []

    def handler(request: httpx.Request):
        calls.append(request.url.path)
        if request.url.path.endswith("/jwks.json"):
            return httpx.Response(200, json=JWKS)
        if request.url.path.endswith("/token/exchange"):
            assert json.loads(request.content)["project_id"] == config.AUTH_PROJECT_ID
            if exchange_status != 200:
                return httpx.Response(exchange_status, json={"error": "invalid_code"})
            return httpx.Response(200, json={"access_token": access_token, "refresh_token": "r", "user": {"avatar_url": "https://a/p.png"}})
        if request.url.path.endswith("/logout"):
            return httpx.Response(204)
        return httpx.Response(404)

    real = httpx.AsyncClient
    monkeypatch.setattr(auth_hub.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    monkeypatch.setattr(auth_hub, "_JWKS", {})
    return asyncio.run(auth_hub.exchange_code("c" * 20)), calls


def test_valid_code_gives_identity_and_ends_service_session(monkeypatch):
    identity, calls = run(token(), monkeypatch=monkeypatch)
    assert identity == {"sub": "u-1", "email": "asha@example.com", "name": "Asha", "avatar_url": "https://a/p.png"}
    assert calls[-1].endswith("/logout")


@pytest.mark.parametrize("bad", [{"aud": "another-app"}, {"iss": "https://evil.example"}, {"exp": int(time.time()) - 10}])
def test_token_for_another_app_or_issuer_is_refused(monkeypatch, bad):
    with pytest.raises(auth_hub.AuthHubError):
        run(token(**bad), monkeypatch=monkeypatch)


def test_unverified_email_is_refused(monkeypatch):
    with pytest.raises(auth_hub.AuthHubError, match="confirm"):
        run(token(email_verified=False), monkeypatch=monkeypatch)


def test_used_code_says_try_again(monkeypatch):
    with pytest.raises(auth_hub.AuthHubError, match="expired"):
        run(token(), exchange_status=400, monkeypatch=monkeypatch)
