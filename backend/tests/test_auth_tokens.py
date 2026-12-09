"""Auth token rules."""


def test_reset_token_is_single_use():
    from backend.services.auth_service import (
        create_reset_token, verify_reset_token, reset_token_matches_password,
    )
    token = create_reset_token("a@example.com", "hash-before")
    claims = verify_reset_token(token)
    assert claims["email"] == "a@example.com"
    assert reset_token_matches_password(claims, "hash-before")
    # After the password changes, the same link must stop working.
    assert not reset_token_matches_password(claims, "hash-after")
