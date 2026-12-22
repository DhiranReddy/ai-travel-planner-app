"""Account deletion keeps other people's trips loadable."""
from pydantic import TypeAdapter

from backend.services.account_deletion import anonymous_email
from backend.utils.validators import LowerEmail


def test_anonymised_member_email_still_validates():
    # Member records are read back through LowerEmail; a reserved domain like .invalid would
    # make the whole member list fail to load for the rest of the group.
    email = anonymous_email("6b2a93429e114889f13a6208")
    assert TypeAdapter(LowerEmail).validate_python(email) == email
    assert email.endswith("@example.com")
