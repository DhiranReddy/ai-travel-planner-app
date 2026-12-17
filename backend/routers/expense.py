"""
Expense router - handles all expense-related endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Optional
from bson import ObjectId
from bson.errors import InvalidId
from datetime import date, datetime, timedelta
from collections import defaultdict
from pydantic import BaseModel, Field

from backend.models.expense import Expense, ExpenseCategory
from backend.models.file import File
from backend.models.trip import Trip
from backend.models.participant import Participant
from backend.models.settlement_transfer import SettlementTransfer, SettlementSplitRef
from backend.models.user import User
from backend.services.currency_service import currency_service
from backend.schemas.expense import (
    CreateExpenseRequest,
    UpdateExpenseRequest,
    ExpenseResponse,
    MarkSplitPaidRequest,
    ExpenseSummary,
    TripExpenseSummaryResponse
)
from backend.dependencies.auth import get_current_user
from backend.utils.logging_config import logger
from backend.utils.validators import drop_required_nulls

router = APIRouter()


class CompleteSettlementTransferRequest(BaseModel):
    """Request schema to mark a settlement transfer as completed."""
    from_participant: str
    to_participant: str
    amount: Optional[float] = Field(default=None, gt=0)


async def _get_trip_with_access(trip_id: str, current_user: User) -> Trip:
    """Fetch trip and validate owner/accepted participant access."""
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )

    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )

    user_id = str(current_user.id)
    if trip.owner_id == user_id:
        return trip

    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "user_id": user_id,
            "status": "accepted",
        }
    )
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this trip"
        )

    return trip


async def _trip_identity_map(trip: Trip) -> dict[str, str]:
    """Map every id a client may send for a person to that person's one canonical id.

    The owner is identified by their user id; members by their participant record id.
    Without this, one person could appear under two ids and "owe themselves".
    """
    owner = str(trip.owner_id)
    ids = {owner: owner, f"owner-{owner}": owner}
    participants = await Participant.find({"trip_id": str(trip.id), "status": "accepted"}).to_list()
    for participant in participants:
        is_owner = participant.user_id and str(participant.user_id) == owner
        canonical = owner if is_owner else str(participant.id)
        ids[str(participant.id)] = canonical
        if participant.user_id:
            ids[str(participant.user_id)] = canonical
    return ids


async def _get_trip_participant_ids(trip: Trip) -> set[str]:
    """Return owner and accepted participant identifiers for validating expense rows."""
    return set(await _trip_identity_map(trip))


def _require_expense_manager(expense: Expense, trip: Trip, current_user: User) -> None:
    if trip.owner_id != str(current_user.id) and expense.created_by != str(current_user.id):
        raise HTTPException(status_code=403, detail="Only the expense creator or trip owner can modify it")


def _require_trip_owner(trip: Trip, current_user: User) -> None:
    if trip.owner_id != str(current_user.id):
        raise HTTPException(status_code=403, detail="Only the trip owner can change settlement state")


def _ensure_split_matches_amount(amount: float, split_between) -> None:
    """Reject splits whose shares do not add up to the expense total (compared in cents)."""
    if not split_between:
        return
    split_cents = sum(round(split.amount * 100) for split in split_between)
    if split_cents != round(amount * 100):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Split amounts must add up to the expense total",
        )


async def _validate_expense_references(trip: Trip, paid_by: str, split_between, receipt_file_id: Optional[str]) -> str:
    """Validate references and rewrite split ids to canonical form; returns the canonical payer id."""
    identity = await _trip_identity_map(trip)
    references = {paid_by, *(split.participant_id for split in split_between)}
    if not references.issubset(identity):
        raise HTTPException(status_code=400, detail="Expense payer and splits must belong to this trip")
    for split in split_between:
        split.participant_id = identity[split.participant_id]
    if receipt_file_id:
        try:
            receipt = await File.get(ObjectId(receipt_file_id))
        except InvalidId as exc:
            raise HTTPException(status_code=400, detail="Invalid receipt file ID") from exc
        if not receipt or receipt.trip_id != str(trip.id):
            raise HTTPException(status_code=400, detail="Receipt file must belong to this trip")
    return identity[paid_by]


async def _mark_transfer_splits_paid(
    trip_id: str,
    from_participant: str,
    to_participant: str,
    amount: Optional[float],
    currency: str,
):
    """Find matching unpaid splits and mark them paid until target amount is reached.

    `amount` is in `currency` (the settlement view's currency); splits are converted before comparing.
    """
    expenses = await Expense.find({"trip_id": trip_id}).sort("+date").to_list()

    matching = []
    for expense in expenses:
        if expense.paid_by != to_participant:
            continue
        for split in expense.split_between:
            if split.participant_id == from_participant and not split.paid:
                try:
                    converted = (await currency_service.convert(split.amount, expense.currency, currency))["converted_amount"]
                except Exception:
                    converted = split.amount
                matching.append((expense, split, converted))

    if not matching:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No unpaid matching splits found for this transfer"
        )

    available_amount = sum(converted for _, _, converted in matching)
    target_amount = amount if amount is not None else available_amount

    if target_amount > available_amount + 0.01:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Requested amount {round(target_amount, 2)} exceeds unpaid amount {round(available_amount, 2)}"
        )

    marked_amount = 0.0
    marked_splits = 0
    modified_expenses = {}
    refs = []

    for expense, split, converted in matching:
        remaining = target_amount - marked_amount
        if remaining <= 0.01:
            break

        if converted <= remaining + 0.01 or marked_splits == 0:
            split.paid = True
            marked_amount += converted
            marked_splits += 1
            modified_expenses[str(expense.id)] = expense
            refs.append(
                SettlementSplitRef(
                    expense_id=str(expense.id),
                    participant_id=split.participant_id,
                    amount=split.amount,
                )
            )

    for expense in modified_expenses.values():
        expense.updated_at = datetime.utcnow()
        await expense.save()

    return {
        "requested_amount": round(target_amount, 2),
        "marked_amount": round(marked_amount, 2),
        "marked_splits": marked_splits,
        "split_refs": refs,
        "currency": currency,
    }


def _trip_days_so_far(trip, today: date | None = None) -> int:
    start = trip.start_date.date() if isinstance(trip.start_date, datetime) else trip.start_date
    end = trip.end_date.date() if isinstance(trip.end_date, datetime) else trip.end_date
    length = (end - start).days + 1
    today = today or datetime.utcnow().date()
    if start <= today <= end:
        return (today - start).days + 1
    return length


# Flights and hotels are often booked months ahead; anything outside this window is a typo.
_BOOKED_AHEAD_DAYS = 365
_AFTER_TRIP_DAYS = 30


def _ensure_date_fits_trip(trip, when) -> None:
    if when is None or not trip.start_date or not trip.end_date:
        return
    def as_date(value) -> date:
        return value.date() if isinstance(value, datetime) else value

    day = as_date(when)
    earliest = as_date(trip.start_date) - timedelta(days=_BOOKED_AHEAD_DAYS)
    latest = as_date(trip.end_date) + timedelta(days=_AFTER_TRIP_DAYS)
    if not (earliest <= day <= latest):
        raise HTTPException(
            status_code=422,
            detail=(
                f"The date has to be between {earliest:%d %b %Y} and {latest:%d %b %Y}: "
                "up to a year before the trip for bookings, or a month after it."
            ),
        )


@router.post("", response_model=ExpenseResponse, status_code=status.HTTP_201_CREATED)
async def create_expense(
    expense_data: CreateExpenseRequest,
    current_user: User = Depends(get_current_user)
):
    """Create a new expense (requires authentication)"""
    logger.info(f"[CREATE_EXPENSE] Creating expense for trip {expense_data.trip_id} by {current_user.email}")
    
    trip = await _get_trip_with_access(expense_data.trip_id, current_user)
    _ensure_date_fits_trip(trip, expense_data.date)
    _ensure_split_matches_amount(expense_data.amount, expense_data.split_between)
    expense_data.paid_by = await _validate_expense_references(
        trip,
        expense_data.paid_by,
        expense_data.split_between,
        expense_data.receipt_file_id,
    )
    
    # Create expense
    expense = Expense(
        trip_id=expense_data.trip_id,
        title=expense_data.title,
        amount=expense_data.amount,
        currency=expense_data.currency,
        category=expense_data.category,
        date=expense_data.date,
        paid_by=expense_data.paid_by,
        split_between=[split.model_dump() for split in expense_data.split_between],
        receipt_file_id=expense_data.receipt_file_id,
        notes=expense_data.notes,
        location=expense_data.location,
        created_by=str(current_user.id)
    )
    
    await expense.insert()
    logger.info(f"[CREATE_EXPENSE] OK Expense created: {expense.id}")
    return expense.to_dict()


@router.get("/trip/{trip_id}", response_model=List[ExpenseResponse])
async def get_trip_expenses(
    trip_id: str,
    category: Optional[ExpenseCategory] = None,
    current_user: User = Depends(get_current_user)
):
    """Get all expenses for a trip (requires authentication)"""
    logger.info(f"[GET_EXPENSES] Fetching expenses for trip {trip_id}")
    
    await _get_trip_with_access(trip_id, current_user)
    
    # Build query
    query = {"trip_id": trip_id}
    if category:
        query["category"] = category
    
    expenses = await Expense.find(query).sort("-date").to_list()
    
    logger.info(f"[GET_EXPENSES] Found {len(expenses)} expenses")
    return [expense.to_dict() for expense in expenses]


@router.get("/trip/{trip_id}/summary", response_model=TripExpenseSummaryResponse)
async def get_trip_expense_summary(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get expense summary for a trip (requires authentication)"""
    logger.info(f"[GET_EXPENSE_SUMMARY] Fetching summary for trip {trip_id}")
    
    trip = await _get_trip_with_access(trip_id, current_user)
    
    expenses = await Expense.find({"trip_id": trip_id}).to_list()
    
    # Target currency is user's preference or USD
    target_currency = current_user.currency_preference or "USD"
    
    total_amount = 0.0
    category_summary = defaultdict(lambda: {"total": 0, "count": 0})
    outstanding = 0.0
    
    # Calculate totals with proper currency conversion
    for expense in expenses:
        try:
            conv = await currency_service.convert(expense.amount, expense.currency, target_currency)
            converted_amount = conv["converted_amount"]
            rate = conv["rate"]
        except Exception as e:
            logger.warning(f"[GET_EXPENSE_SUMMARY] Currency conversion failed for {expense.currency} to {target_currency}: {e}")
            converted_amount = expense.amount
            rate = 1.0
            
        total_amount += converted_amount
        category_summary[expense.category]["total"] += converted_amount
        category_summary[expense.category]["count"] += 1
        
        for split in expense.split_between:
            if not split.paid and split.participant_id != expense.paid_by:
                outstanding += split.amount * rate
                
    by_category = [
        ExpenseSummary(
            category=cat,
            total=round(data["total"], 2),
            count=data["count"],
            currency=target_currency
        )
        for cat, data in category_summary.items()
    ]
    
    # Calculate budget information
    trip_budget = trip.budget
    budget_remaining = None
    budget_utilization = None
    over_budget = False
    
    if trip_budget:
        budget_remaining = round(trip_budget - total_amount, 2)
        budget_utilization = round((total_amount / trip_budget) * 100, 2) if trip_budget > 0 else 0
        over_budget = total_amount > trip_budget
        
    logger.info(f"[GET_EXPENSE_SUMMARY] Total: {total_amount}, Outstanding: {outstanding}, Budget: {trip_budget} in {target_currency}")
    
    return TripExpenseSummaryResponse(
        total_expenses=round(total_amount, 2),
        currency=target_currency,
        by_category=by_category,
        total_count=len(expenses),
        outstanding_amount=round(outstanding, 2),
        trip_budget=trip_budget,
        budget_remaining=budget_remaining,
        budget_utilization_percent=budget_utilization,
        over_budget=over_budget
    )


@router.get("/trip/{trip_id}/settlement")
async def get_trip_settlement(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Calculate expense settlement - who owes whom
    Returns a list of settlements showing optimal payment transfers
    """
    logger.info(f"[GET_SETTLEMENT] Calculating settlement for trip {trip_id}")
    
    trip = await _get_trip_with_access(trip_id, current_user)
    
    # Get all expenses and participant context for the trip
    expenses = await Expense.find({"trip_id": trip_id}).to_list()
    participants = await Participant.find({"trip_id": trip_id, "status": "accepted"}).to_list()

    participant_names = {}
    for participant in participants:
        display_name = participant.name or participant.email
        participant_names[str(participant.id)] = display_name
        if participant.user_id:
            participant_names[participant.user_id] = display_name

    # Add owner fallback if owner is not in participant table
    if trip.owner_id and trip.owner_id not in participant_names:
        owner = current_user if str(current_user.id) == trip.owner_id else await User.get(ObjectId(trip.owner_id))
        participant_names[trip.owner_id] = (owner.name if owner else None) or trip.owner_email
    
    target_currency = current_user.currency_preference or "USD"
    
    if not expenses:
        return {
            "trip_id": trip_id,
            "trip_name": trip.name,
            "currency": target_currency,
            "settlements": [],
            "balances": {},
            "participant_names": participant_names,
            "recommendations": [
                "No expenses recorded yet. Add shared expenses first to generate settlements."
            ],
            "summary_text": "No expense data yet.",
            "total_expenses": 0,
            "is_settled": True
        }
    
    # Outstanding balances from unpaid splits. Positive: should receive money. Negative: owes money.
    # Suggestions are per (debtor, payer) pair rather than netted across everyone, because completing
    # a transfer marks that debtor's splits on that payer's expenses as paid.
    balances = defaultdict(float)
    pair_debts = defaultdict(float)
    for expense in expenses:
        for split in expense.split_between:
            if split.paid or split.participant_id == expense.paid_by:
                continue
            try:
                conv = await currency_service.convert(split.amount, expense.currency, target_currency)
                converted_split_amount = conv["converted_amount"]
            except Exception as e:
                logger.warning(f"[GET_SETTLEMENT] Conversion failed for {expense.currency} to {target_currency}: {e}")
                converted_split_amount = split.amount
            balances[expense.paid_by] += converted_split_amount
            balances[split.participant_id] -= converted_split_amount
            pair_debts[(split.participant_id, expense.paid_by)] += converted_split_amount

    settlements = []
    for (debtor_id, creditor_id), transfer_amount in sorted(pair_debts.items(), key=lambda kv: -kv[1]):
        if transfer_amount < 0.01:
            continue
        settlements.append({
            "from_participant": debtor_id,
            "to_participant": creditor_id,
            "from_name": participant_names.get(debtor_id, "Unknown"),
            "to_name": participant_names.get(creditor_id, "Unknown"),
            "amount": round(transfer_amount, 2),
            "currency": target_currency,
            "note": f"{participant_names.get(debtor_id, 'Unknown')} pays {participant_names.get(creditor_id, 'Unknown')} {round(transfer_amount, 2)} {target_currency}"
        })

    total_converted_expenses = 0.0
    for expense in expenses:
        try:
            conv = await currency_service.convert(expense.amount, expense.currency, target_currency)
            total_converted_expenses += conv["converted_amount"]
        except Exception:
            total_converted_expenses += expense.amount
            
    is_settled = len(settlements) == 0
    
    # Round balances for display
    display_balances = {k: round(v, 2) for k, v in balances.items()}

    recommendations = []
    if settlements:
        top_transfer = max(settlements, key=lambda x: x["amount"])
        recommendations.append(
            f"Start with the largest transfer: {top_transfer['from_name']} -> {top_transfer['to_name']} ({top_transfer['amount']} {target_currency})."
        )
        if len(settlements) > 1:
            recommendations.append(
                f"Complete {len(settlements)} payments to fully settle this trip."
            )
    else:
        recommendations.append("Everyone is balanced. No payments are required.")

    debtors_count = len([v for v in display_balances.values() if v < -0.01])
    creditors_count = len([v for v in display_balances.values() if v > 0.01])
    summary_text = (
        f"{debtors_count} participant(s) owe money and {creditors_count} should receive money."
        if not is_settled
        else "All balances are settled."
    )
    
    logger.info(f"[GET_SETTLEMENT] OK {len(settlements)} settlements calculated")
    
    return {
        "trip_id": trip_id,
        "trip_name": trip.name,
        "currency": target_currency,
        "settlements": settlements,
        "balances": display_balances,
        "participant_names": participant_names,
        "recommendations": recommendations,
        "summary_text": summary_text,
        "total_expenses": round(total_converted_expenses, 2),
        "is_settled": is_settled
    }


@router.post("/trip/{trip_id}/settlement/complete")
async def complete_settlement_transfer(
    trip_id: str,
    request: CompleteSettlementTransferRequest,
    current_user: User = Depends(get_current_user)
):
    """Mark matching unpaid splits as paid for a settlement transfer."""
    logger.info(
        f"[COMPLETE_SETTLEMENT] trip={trip_id} from={request.from_participant} to={request.to_participant} amount={request.amount}"
    )

    trip = await _get_trip_with_access(trip_id, current_user)
    _require_trip_owner(trip, current_user)
    participant_ids = await _get_trip_participant_ids(trip)
    if request.from_participant not in participant_ids or request.to_participant not in participant_ids:
        raise HTTPException(status_code=400, detail="Settlement participants must belong to this trip")

    result = await _mark_transfer_splits_paid(
        trip_id=trip_id,
        from_participant=request.from_participant,
        to_participant=request.to_participant,
        amount=request.amount,
        currency=(current_user.currency_preference or "USD"),
    )

    transfer = SettlementTransfer(
        trip_id=trip_id,
        from_participant=request.from_participant,
        to_participant=request.to_participant,
        amount_requested=result["requested_amount"],
        amount_marked=result["marked_amount"],
        currency=result["currency"],
        split_refs=result["split_refs"],
        created_by=str(current_user.id),
    )
    await transfer.insert()

    return {
        "message": "Settlement transfer marked as completed",
        "transfer_id": str(transfer.id),
        "from_participant": request.from_participant,
        "to_participant": request.to_participant,
        "requested_amount": result["requested_amount"],
        "marked_amount": result["marked_amount"],
        "marked_splits": result["marked_splits"],
    }


@router.get("/trip/{trip_id}/settlement/history")
async def get_settlement_history(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Return settlement transfer audit history for a trip."""
    await _get_trip_with_access(trip_id, current_user)

    transfers = await SettlementTransfer.find({"trip_id": trip_id}).sort("-created_at").to_list()
    return {
        "trip_id": trip_id,
        "history": [item.to_dict() for item in transfers],
    }


@router.post("/trip/{trip_id}/settlement/undo/{transfer_id}")
async def undo_settlement_transfer(
    trip_id: str,
    transfer_id: str,
    current_user: User = Depends(get_current_user)
):
    """Undo a previously completed settlement transfer."""
    trip = await _get_trip_with_access(trip_id, current_user)

    try:
        transfer = await SettlementTransfer.get(ObjectId(transfer_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid transfer ID format"
        )

    if not transfer or transfer.trip_id != trip_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Settlement transfer not found"
        )

    if trip.owner_id != str(current_user.id) and transfer.created_by != str(current_user.id):
        raise HTTPException(status_code=403, detail="Only the transfer creator or trip owner can undo it")

    if transfer.undone_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Settlement transfer already undone"
        )

    restored_count = 0
    for ref in transfer.split_refs:
        try:
            expense = await Expense.get(ObjectId(ref.expense_id))
        except Exception:
            expense = None

        if not expense or expense.trip_id != trip_id:
            continue

        changed = False
        for split in expense.split_between:
            if split.participant_id == ref.participant_id and split.paid:
                split.paid = False
                restored_count += 1
                changed = True
                break

        if changed:
            expense.updated_at = datetime.utcnow()
            await expense.save()

    transfer.undone_by = str(current_user.id)
    transfer.undone_at = datetime.utcnow()
    await transfer.save()

    return {
        "message": "Settlement transfer undone",
        "transfer_id": str(transfer.id),
        "restored_splits": restored_count,
    }


@router.post("/trip/{trip_id}/settlement/settle-all")
async def settle_all_transfers(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Complete all currently suggested settlement transfers."""
    trip = await _get_trip_with_access(trip_id, current_user)
    _require_trip_owner(trip, current_user)
    # Reuse current settlement output to drive deterministic transfer completion.
    settlement = await get_trip_settlement(trip_id=trip_id, current_user=current_user)
    if settlement.get("is_settled"):
        return {
            "message": "Trip is already settled",
            "completed": 0,
            "transfer_ids": [],
        }

    transfer_ids = []
    completed = 0
    for row in settlement.get("settlements", []):
        result = await _mark_transfer_splits_paid(
            trip_id=trip_id,
            from_participant=row["from_participant"],
            to_participant=row["to_participant"],
            amount=None,  # every unpaid split behind this suggestion
            currency=settlement["currency"],
        )
        transfer = SettlementTransfer(
            trip_id=trip_id,
            from_participant=row["from_participant"],
            to_participant=row["to_participant"],
            amount_requested=result["requested_amount"],
            amount_marked=result["marked_amount"],
            currency=row.get("currency", "USD"),
            split_refs=result["split_refs"],
            created_by=str(current_user.id),
        )
        await transfer.insert()
        transfer_ids.append(str(transfer.id))
        completed += 1

    return {
        "message": "Settle all completed",
        "completed": completed,
        "transfer_ids": transfer_ids,
    }


@router.get("/{expense_id}", response_model=ExpenseResponse)
async def get_expense(
    expense_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get a specific expense (requires authentication)"""
    try:
        expense = await Expense.get(ObjectId(expense_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid expense ID format"
        )
    
    if not expense:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense not found"
        )

    await _get_trip_with_access(expense.trip_id, current_user)
    
    return expense.to_dict()


@router.patch("/{expense_id}", response_model=ExpenseResponse)
async def update_expense(
    expense_id: str,
    expense_data: UpdateExpenseRequest,
    current_user: User = Depends(get_current_user)
):
    """Update an expense (requires authentication)"""
    try:
        expense = await Expense.get(ObjectId(expense_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid expense ID format"
        )
    
    if not expense:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense not found"
        )

    trip = await _get_trip_with_access(expense.trip_id, current_user)
    _require_expense_manager(expense, trip, current_user)
    
    # Update fields
    update_data = drop_required_nulls(Expense, expense_data.model_dump(exclude_unset=True))
    if "date" in update_data:
        _ensure_date_fits_trip(trip, update_data["date"])
    if "split_between" in update_data:
        update_data["split_between"] = [split.model_dump() for split in expense_data.split_between]

    if "amount" in update_data or "split_between" in update_data:
        _ensure_split_matches_amount(
            update_data.get("amount", expense.amount),
            expense_data.split_between if expense_data.split_between is not None else expense.split_between,
        )
    splits = expense_data.split_between if expense_data.split_between is not None else expense.split_between
    paid_by = await _validate_expense_references(
        trip,
        update_data.get("paid_by", expense.paid_by),
        splits,
        update_data.get("receipt_file_id", expense.receipt_file_id),
    )
    if "paid_by" in update_data:
        update_data["paid_by"] = paid_by
    if "split_between" in update_data:
        update_data["split_between"] = [split.model_dump() for split in splits]
    
    for field, value in update_data.items():
        setattr(expense, field, value)
    
    expense.updated_at = datetime.utcnow()
    await expense.save()
    
    logger.info(f"[UPDATE_EXPENSE] OK Expense updated: {expense_id}")
    return expense.to_dict()


@router.patch("/{expense_id}/mark-paid", response_model=ExpenseResponse)
async def mark_split_paid(
    expense_id: str,
    payment_data: MarkSplitPaidRequest,
    current_user: User = Depends(get_current_user)
):
    """Mark a participant's split as paid/unpaid (requires authentication)"""
    try:
        expense = await Expense.get(ObjectId(expense_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid expense ID format"
        )
    
    if not expense:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense not found"
        )

    trip = await _get_trip_with_access(expense.trip_id, current_user)
    _require_expense_manager(expense, trip, current_user)
    
    # Find and update the split
    found = False
    for split in expense.split_between:
        if split.participant_id == payment_data.participant_id:
            split.paid = payment_data.paid
            found = True
            break
    
    if not found:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Participant not found in expense splits"
        )
    
    expense.updated_at = datetime.utcnow()
    await expense.save()
    
    logger.info(f"[MARK_PAID] OK Split updated for {payment_data.participant_id}")
    return expense.to_dict()


@router.get("/trip/{trip_id}/analytics")
async def get_trip_expense_analytics(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """Get detailed expense analytics for charts and visualizations"""
    logger.info(f"[EXPENSE_ANALYTICS] Fetching analytics for trip {trip_id}")
    
    trip = await _get_trip_with_access(trip_id, current_user)
    
    expenses = await Expense.find({"trip_id": trip_id}).sort("+date").to_list()
    
    target_currency = current_user.currency_preference or "USD"
    
    if not expenses:
        return {
            "total_spent": 0,
            "currency": target_currency,
            "budget": trip.budget,
            "by_category": [],
            "daily_spending": [],
            "top_expenses": [],
            "average_daily": 0,
            "days_tracked": 0
        }
    
    # Calculate converted totals and breakdown
    total_spent = 0.0
    category_totals = defaultdict(float)
    daily_totals = defaultdict(float)
    converted_expenses_list = []
    
    for expense in expenses:
        try:
            conv = await currency_service.convert(expense.amount, expense.currency, target_currency)
            converted_amount = conv["converted_amount"]
        except Exception as e:
            logger.warning(f"[EXPENSE_ANALYTICS] Conversion failed for {expense.currency} to {target_currency}: {e}")
            converted_amount = expense.amount
            
        total_spent += converted_amount
        category_totals[expense.category] += converted_amount
        
        date_str = expense.date.strftime("%Y-%m-%d") if expense.date else "Unknown"
        daily_totals[date_str] += converted_amount
        
        converted_expenses_list.append({
            "id": str(expense.id),
            "title": expense.title,
            "amount": round(converted_amount, 2),
            "category": expense.category,
            "date": expense.date.isoformat() if expense.date else None
        })
    
    by_category = [
        {
            "category": cat,
            "amount": round(amount, 2),
            "percentage": round((amount / total_spent) * 100, 2) if total_spent > 0 else 0
        }
        for cat, amount in category_totals.items()
    ]
    
    daily_spending = [
        {"date": date, "amount": round(amount, 2)}
        for date, amount in sorted(daily_totals.items())
    ]
    
    top_expenses = sorted(converted_expenses_list, key=lambda e: e["amount"], reverse=True)[:5]
    
    # Average per trip day: the full trip before departure and after return,
    # the days so far while travelling. Days with no spending still count.
    days_tracked = _trip_days_so_far(trip)
    average_daily = round(total_spent / days_tracked, 2) if days_tracked > 0 else 0
    
    logger.info(f"[EXPENSE_ANALYTICS] OK Total: {total_spent}, Categories: {len(by_category)}, Days: {days_tracked}")
    
    return {
        "total_spent": round(total_spent, 2),
        "currency": target_currency,
        "budget": trip.budget,
        "by_category": by_category,
        "daily_spending": daily_spending,
        "top_expenses": top_expenses,
        "average_daily": average_daily,
        "days_tracked": days_tracked
    }


@router.delete("/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_expense(
    expense_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete an expense (requires authentication)"""
    try:
        expense = await Expense.get(ObjectId(expense_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid expense ID format"
        )
    
    if not expense:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Expense not found"
        )

    trip = await _get_trip_with_access(expense.trip_id, current_user)
    _require_expense_manager(expense, trip, current_user)
    
    await expense.delete()
    logger.info(f"[DELETE_EXPENSE] OK Expense deleted: {expense_id}")
