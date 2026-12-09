"""Helpers for private, token-based trip sharing."""

from typing import Any, Dict, Optional, Tuple

from backend.services.auth_service import get_password_hash, verify_password

DEFAULT_SHARE_SETTINGS = {
    "allow_viewing": True,
    "allow_downloading": False,
    "requires_password": False,
    "password": None,
}


def sanitize_share_settings(settings: Optional[dict]) -> Dict[str, Any]:
    """Return only public, non-secret share settings."""
    settings = settings or {}
    return {
        "allow_viewing": bool(settings.get("allow_viewing", True)),
        "allow_downloading": bool(settings.get("allow_downloading", False)),
        "requires_password": bool(settings.get("requires_password", False)),
    }


def apply_share_settings(
    current_settings: Optional[dict],
    password_hash: Optional[str],
    updates: dict,
) -> Tuple[Dict[str, Any], Optional[str]]:
    """Apply validated settings, migrating any legacy plaintext password."""
    current = sanitize_share_settings(current_settings)
    legacy_password = (current_settings or {}).get("password")
    if legacy_password and not password_hash:
        password_hash = get_password_hash(str(legacy_password))

    for key in ("allow_viewing", "allow_downloading", "requires_password"):
        if key in updates and updates[key] is not None:
            current[key] = updates[key]

    new_password = updates.get("password")
    if new_password:
        password_hash = get_password_hash(new_password)

    if current["requires_password"] and not password_hash:
        raise ValueError("Set a share password before enabling password protection")
    if not current["requires_password"]:
        password_hash = None

    # Keep a legacy-compatible null field in storage, never the plaintext value.
    current["password"] = None
    return current, password_hash


def verify_share_password(password: str, password_hash: Optional[str]) -> bool:
    if not password or not password_hash:
        return False
    try:
        return verify_password(password, password_hash)
    except Exception:
        return False
