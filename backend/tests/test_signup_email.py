"""Sign-up sends a verification email, and a mail failure never escapes."""

from unittest.mock import patch

from backend.routers import auth as auth_router


def test_signup_sends_verification_and_swallows_errors():
    with patch.object(auth_router.email_service, "send_verification_email", return_value=True) as send:
        auth_router._send_signup_verification("new@example.com", "New User")
    assert send.call_args.kwargs["to_email"] == "new@example.com"
    assert send.call_args.kwargs["verification_token"]

    with patch.object(auth_router.email_service, "send_verification_email", side_effect=OSError("smtp down")):
        auth_router._send_signup_verification("new@example.com", "New User")  # must not raise
