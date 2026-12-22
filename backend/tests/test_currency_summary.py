"""Trip totals convert each expense from its own currency."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from backend.routers import currency as currency_router

RATES = {("USD", "USD"): 1.0, ("EUR", "USD"): 1.1}


async def fake_convert(amount, src, dst):
    return {"rate": RATES[(src, dst)], "converted_amount": amount * RATES[(src, dst)]}


@pytest.mark.asyncio
async def test_mixed_currency_expenses_are_converted_individually():
    # The payer's own unpaid share (p1 on the USD bill) isn't owed to anyone.
    usd = SimpleNamespace(amount=100.0, currency="USD", category="food", paid_by="p1", split_between=[
        SimpleNamespace(participant_id="p1", paid=False, amount=50.0),
        SimpleNamespace(participant_id="p2", paid=False, amount=50.0),
    ])
    eur = SimpleNamespace(amount=10.0, currency="EUR", category="food", paid_by="p2", split_between=[
        SimpleNamespace(participant_id="p1", paid=True, amount=5.0),
    ])
    user = SimpleNamespace(currency_preference="EUR")
    query = SimpleNamespace(to_list=AsyncMock(return_value=[usd, eur]))

    with patch.object(currency_router, "_get_trip_with_access", AsyncMock()), \
         patch.object(currency_router.Expense, "find", return_value=query), \
         patch.object(currency_router.currency_service, "convert", side_effect=fake_convert):
        result = await currency_router.get_converted_trip_summary("t1", "usd", user)

    assert result["total_expenses"] == 111.0       # 100 USD + 10 EUR * 1.1
    assert result["outstanding_amount"] == 50.0
    assert result["from_currency"] == "EUR" and result["rate"] == 1.1
