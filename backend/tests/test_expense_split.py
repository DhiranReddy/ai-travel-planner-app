import pytest
from fastapi import HTTPException

from backend.routers.expense import _ensure_split_matches_amount
from backend.schemas.expense import ExpenseSplitCreate


def _splits(*amounts):
    return [ExpenseSplitCreate(participant_id=f"p{i}", amount=a) for i, a in enumerate(amounts)]


def test_split_matching_total_to_the_cent_is_accepted():
    _ensure_split_matches_amount(100.0, _splits(33.34, 33.33, 33.33))
    _ensure_split_matches_amount(0.3, _splits(0.1, 0.2))
    _ensure_split_matches_amount(50.0, [])  # no split recorded


def test_split_not_matching_total_is_rejected():
    with pytest.raises(HTTPException) as exc:
        _ensure_split_matches_amount(10.0, _splits(4.0, 5.0))
    assert exc.value.status_code == 422
