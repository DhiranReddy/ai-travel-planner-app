"""Persisted itemized expense splitting endpoints."""

from collections import defaultdict
from datetime import datetime
from decimal import Decimal
from typing import Optional

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.dependencies.auth import get_current_user
from backend.models.advanced_expense import AdvancedExpense, ExpenseSplitCalculator
from backend.models.participant import Participant, ParticipantStatus
from backend.models.trip import Trip
from backend.models.user import User
from backend.schemas.advanced_expense import CreateAdvancedExpenseSchema
from backend.utils.logging_config import logger

router = APIRouter()


async def _authorized_trip(trip_id: str, user: User) -> tuple[Trip, list[Participant]]:
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid trip ID format") from exc
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")

    participants = await Participant.find({"trip_id": trip_id, "status": ParticipantStatus.ACCEPTED.value}).to_list()
    accepted = any(
        participant.user_id == str(user.id) and participant.status == ParticipantStatus.ACCEPTED
        for participant in participants
    )
    if trip.owner_id != str(user.id) and not accepted:
        raise HTTPException(status_code=403, detail="Not authorized to access trip expenses")
    return trip, participants


def _participant_ids(trip: Trip, participants: list[Participant]) -> list[str]:
    ids = [participant.user_id or str(participant.id) for participant in participants]
    if trip.owner_id not in ids:
        ids.append(trip.owner_id)
    return ids


def _balances(expenses: list[AdvancedExpense], participant_ids: list[str]) -> dict[str, Decimal]:
    balances = {participant_id: Decimal("0") for participant_id in participant_ids}
    for expense in expenses:
        if expense.settled:
            continue
        for participant_id, share in expense.participants.items():
            balances.setdefault(participant_id, Decimal("0"))
            balances[participant_id] += share.paid_amount - share.owes_amount
    return balances


@router.post("/trips/{trip_id}/create-itemized", status_code=status.HTTP_201_CREATED)
async def create_itemized_expense(
    trip_id: str,
    expense_data: CreateAdvancedExpenseSchema,
    current_user: User = Depends(get_current_user),
):
    trip, participant_docs = await _authorized_trip(trip_id, current_user)
    participant_ids = _participant_ids(trip, participant_docs)
    if expense_data.paid_by not in participant_ids:
        raise HTTPException(status_code=400, detail="Payer must be a trip participant")

    is_valid, error = ExpenseSplitCalculator.validate_splits(expense_data.items, expense_data.total_amount)
    if not is_valid:
        raise HTTPException(status_code=400, detail=error)

    if expense_data.split_type == "itemized":
        splits = ExpenseSplitCalculator.calculate_itemized_split(expense_data.items, participant_ids)
    else:
        splits = ExpenseSplitCalculator.calculate_equal_split(expense_data.total_amount, participant_ids)

    participant_expenses = {
        participant_id: {
            "participant_id": participant_id,
            "paid_amount": expense_data.total_amount if participant_id == expense_data.paid_by else Decimal("0"),
            "owes_amount": splits.get(participant_id, Decimal("0")),
            "items_bought": 0,
        }
        for participant_id in participant_ids
    }

    expense = AdvancedExpense(
        trip_id=trip_id,
        created_by=str(current_user.id),
        title=expense_data.title,
        category=expense_data.category,
        description=expense_data.description,
        date=expense_data.date or datetime.utcnow(),
        items=expense_data.items,
        total_amount=expense_data.total_amount,
        currency=expense_data.currency or "USD",
        payment_method=expense_data.payment_method,
        paid_by=expense_data.paid_by,
        split_type=expense_data.split_type,
        participants=participant_expenses,
        receipt_url=expense_data.receipt_url,
        tags=expense_data.tags or [],
    )
    await expense.insert()
    logger.info("Created advanced expense %s for trip %s", expense.id, trip_id)
    return {
        "id": str(expense.id),
        "message": "Itemized expense created successfully",
        "expense": expense.to_dict(),
        "splits": {key: float(value) for key, value in splits.items()},
    }


@router.post("/trips/{trip_id}/calculate-settlements")
async def calculate_settlements(trip_id: str, current_user: User = Depends(get_current_user)):
    trip, participant_docs = await _authorized_trip(trip_id, current_user)
    expenses = await AdvancedExpense.find({"trip_id": trip_id}).to_list()
    balances = _balances(expenses, _participant_ids(trip, participant_docs))
    settlements = ExpenseSplitCalculator.settle_balances(balances)
    currency = expenses[0].currency if expenses else "USD"
    return {
        "settlements": [
            {**transfer, "amount": float(transfer["amount"]), "currency": currency}
            for transfer in settlements
        ],
        "total_transfers": len(settlements),
        "currency": currency,
        "final_balances": {key: float(value) for key, value in balances.items()},
    }


@router.get("/trips/{trip_id}/summary")
async def get_expense_summary(trip_id: str, current_user: User = Depends(get_current_user)):
    trip, participant_docs = await _authorized_trip(trip_id, current_user)
    expenses = await AdvancedExpense.find({"trip_id": trip_id}).to_list()
    totals = defaultdict(Decimal)
    total = Decimal("0")
    for expense in expenses:
        total += expense.total_amount
        totals[expense.category] += expense.total_amount
    balances = _balances(expenses, _participant_ids(trip, participant_docs))
    settlements = ExpenseSplitCalculator.settle_balances(balances)
    return {
        "total_expenses": float(total),
        "expense_count": len(expenses),
        "total_by_category": {key: float(value) for key, value in totals.items()},
        "per_person_total": float(total / len(balances)) if balances else 0,
        "settlements_needed": len(settlements),
        "fully_settled": not settlements,
        "currency": expenses[0].currency if expenses else "USD",
    }


@router.get("/trips/{trip_id}/expenses")
async def list_trip_expenses(
    trip_id: str,
    category: Optional[str] = Query(None),
    paid_by: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
):
    await _authorized_trip(trip_id, current_user)
    query = {"trip_id": trip_id}
    if category:
        query["category"] = category
    if paid_by:
        query["paid_by"] = paid_by
    expenses = await AdvancedExpense.find(query).sort("-date").to_list()
    return {"expenses": [expense.to_dict() for expense in expenses], "total_count": len(expenses)}


@router.post("/expenses/{expense_id}/mark-settled")
async def mark_expense_settled(expense_id: str, current_user: User = Depends(get_current_user)):
    try:
        expense = await AdvancedExpense.get(ObjectId(expense_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid expense ID format") from exc
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")

    trip, _ = await _authorized_trip(expense.trip_id, current_user)
    if expense.created_by != str(current_user.id) and trip.owner_id != str(current_user.id):
        raise HTTPException(status_code=403, detail="Only the expense creator or trip owner can settle it")
    expense.settled = True
    expense.updated_at = datetime.utcnow()
    await expense.save()
    return {"message": "Expense marked as settled", "expense": expense.to_dict()}
