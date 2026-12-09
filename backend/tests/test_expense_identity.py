"""One person has one id in expenses, whichever id the client sends."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from bson import ObjectId

from backend.routers import expense as expense_router


@pytest.mark.asyncio
async def test_payer_and_split_ids_are_canonicalised():
    trip = SimpleNamespace(id=ObjectId(), owner_id="owner-user")
    member = SimpleNamespace(id=ObjectId(), user_id="member-user")
    query = SimpleNamespace(to_list=AsyncMock(return_value=[member]))
    splits = [
        SimpleNamespace(participant_id="owner-owner-user"),  # legacy synthetic owner id
        SimpleNamespace(participant_id="member-user"),       # member's user id
    ]

    with patch.object(expense_router.Participant, "find", return_value=query):
        payer = await expense_router._validate_expense_references(trip, "owner-user", splits, None)

    assert payer == "owner-user"
    assert [s.participant_id for s in splits] == ["owner-user", str(member.id)]
