"""
Google sign-in through the shared auth service (auth.dhiranreddy.cyou).

The browser comes back from Google with a one-time code. We swap it for the service's tokens,
verify the access token against the service's public keys, and take the person's identity from
it. WandrAI then signs them in with its own session, so the service's session is ended at once.
"""

import time

import httpx
from jose import jwt

from backend.utils.config import config
from backend.utils.logging_config import logger

_JWKS: dict = {}
_JWKS_FETCHED = 0.0
_JWKS_TTL_S = 3600


class AuthHubError(Exception):
    """The code was refused, or the service couldn't be reached. The message is safe to show."""


async def _jwks(client: httpx.AsyncClient, refresh: bool = False) -> dict:
    global _JWKS, _JWKS_FETCHED
    if refresh or not _JWKS or time.monotonic() - _JWKS_FETCHED > _JWKS_TTL_S:
        r = await client.get(f"{config.AUTH_SERVICE_URL}/.well-known/jwks.json")
        r.raise_for_status()
        _JWKS, _JWKS_FETCHED = r.json(), time.monotonic()
    return _JWKS


def verify_access_token(token: str, jwks: dict) -> dict:
    """Claims of a service access token issued for WandrAI; raises if it isn't one."""
    return jwt.decode(
        token, jwks, algorithms=["RS256"],
        audience=config.AUTH_PROJECT_ID, issuer=config.AUTH_SERVICE_URL,
    )


async def exchange_code(code: str) -> dict:
    """Swap the one-time code for a verified identity: sub, email, name, avatar_url."""
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.post(
                f"{config.AUTH_SERVICE_URL}/token/exchange",
                json={"code": code, "project_id": config.AUTH_PROJECT_ID},
            )
            if r.status_code == 400:
                raise AuthHubError("That sign-in link has expired. Try signing in with Google again.")
            r.raise_for_status()
            tokens = r.json()
            try:
                claims = verify_access_token(tokens["access_token"], await _jwks(client))
            except jwt.JWTError:
                # The service may have rotated its signing key since we cached it.
                claims = verify_access_token(tokens["access_token"], await _jwks(client, refresh=True))
            # WandrAI keeps its own session; don't leave the service's one open.
            try:
                await client.post(f"{config.AUTH_SERVICE_URL}/logout", json={"refresh_token": tokens["refresh_token"]})
            except httpx.HTTPError:
                pass
    except AuthHubError:
        raise
    except (httpx.HTTPError, jwt.JWTError, KeyError, ValueError) as exc:
        logger.error(f"[AUTH_HUB] Code exchange failed: {exc!r}")
        raise AuthHubError("Google sign-in isn't working right now. Try again, or use your email and password.") from exc

    if not claims.get("email") or not claims.get("email_verified"):
        raise AuthHubError("Google didn't confirm that email address, so we can't sign you in with it.")
    return {
        "sub": claims["sub"],
        "email": claims["email"].strip().lower(),
        "name": (claims.get("name") or "").strip(),
        "avatar_url": (tokens.get("user") or {}).get("avatar_url"),
    }
