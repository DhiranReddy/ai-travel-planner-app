"""Currency conversion router."""

from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, Query, status
from bson import ObjectId
from bson.errors import InvalidId

from backend.dependencies.auth import get_current_user
from backend.models.expense import Expense
from backend.models.participant import Participant
from backend.models.trip import Trip
from backend.schemas.currency import (
    ConvertCurrencyRequest,
    ConvertCurrencyResponse,
    ConvertedExpenseSummaryResponse,
    ExchangeRatesResponse,
    SupportedCurrenciesResponse,
)
from backend.services.currency_service import currency_service
from backend.utils.logging_config import logger

router = APIRouter()


async def _get_trip_with_access(trip_id: str, current_user) -> Trip:
    """Fetch trip and validate owner/accepted participant access."""
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format",
        )

    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found",
        )

    user_id = str(current_user.id)
    if trip.owner_id == user_id:
        return trip

    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "$or": [{"user_id": user_id}, {"email": current_user.email}],
            "status": "accepted",
        }
    )
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this trip",
        )

    return trip


@router.get("/rates", response_model=ExchangeRatesResponse)
async def get_exchange_rates(
    base: str = Query("USD", min_length=3, max_length=3),
    current_user=Depends(get_current_user),
):
    """Get exchange rates relative to base currency."""
    try:
        return await currency_service.get_rates(base)
    except Exception as exc:
        logger.error(f"[CURRENCY_RATES] Failed to fetch rates: {exc}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to fetch exchange rates right now",
        )


@router.get("/supported", response_model=SupportedCurrenciesResponse)
async def get_supported_currencies(
    base: str = Query("USD", min_length=3, max_length=3),
    current_user=Depends(get_current_user),
):
    """Get supported currency codes."""
    try:
        currencies = await currency_service.get_supported_currencies(base)
        return {"currencies": currencies}
    except Exception as exc:
        logger.error(f"[CURRENCY_SUPPORTED] Failed to fetch supported list: {exc}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to fetch supported currencies",
        )


@router.post("/convert", response_model=ConvertCurrencyResponse)
async def convert_currency(
    payload: ConvertCurrencyRequest,
    current_user=Depends(get_current_user),
):
    """Convert an amount between two currencies."""
    try:
        return await currency_service.convert(
            amount=payload.amount,
            from_currency=payload.from_currency,
            to_currency=payload.to_currency,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception as exc:
        logger.error(f"[CURRENCY_CONVERT] Failed conversion: {exc}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to convert currency right now",
        )


@router.get("/trip/{trip_id}/summary", response_model=ConvertedExpenseSummaryResponse)
async def get_converted_trip_summary(
    trip_id: str,
    target_currency: str = Query(..., min_length=3, max_length=3),
    current_user=Depends(get_current_user),
):
    """Convert trip expense totals and category totals to target currency."""
    await _get_trip_with_access(trip_id, current_user)

    expenses = await Expense.find({"trip_id": trip_id}).to_list()
    if not expenses:
        return {
            "trip_id": trip_id,
            "from_currency": target_currency.upper(),
            "to_currency": target_currency.upper(),
            "rate": 1.0,
            "total_expenses": 0.0,
            "outstanding_amount": 0.0,
            "by_category": {},
        }

    source_currency = expenses[0].currency.upper()
    target_currency = target_currency.upper()

    if source_currency == target_currency:
        category_totals = defaultdict(float)
        outstanding = 0.0
        total_expenses = 0.0
        for expense in expenses:
            total_expenses += expense.amount
            category_totals[expense.category] += expense.amount
            for split in expense.split_between:
                if not split.paid:
                    outstanding += split.amount
        return {
            "trip_id": trip_id,
            "from_currency": source_currency,
            "to_currency": target_currency,
            "rate": 1.0,
            "total_expenses": round(total_expenses, 2),
            "outstanding_amount": round(outstanding, 2),
            "by_category": {k: round(v, 2) for k, v in category_totals.items()},
        }

    conversion = await currency_service.convert(1.0, source_currency, target_currency)
    rate = conversion["rate"]

    category_totals = defaultdict(float)
    outstanding = 0.0
    total_expenses = 0.0

    for expense in expenses:
        total_expenses += expense.amount * rate
        category_totals[expense.category] += expense.amount * rate
        for split in expense.split_between:
            if not split.paid:
                outstanding += split.amount * rate

    return {
        "trip_id": trip_id,
        "from_currency": source_currency,
        "to_currency": target_currency,
        "rate": rate,
        "total_expenses": round(total_expenses, 2),
        "outstanding_amount": round(outstanding, 2),
        "by_category": {k: round(v, 2) for k, v in category_totals.items()},
    }
