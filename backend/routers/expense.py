"""
Expense router - handles all expense-related endpoints (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Optional
from bson import ObjectId
from bson.errors import InvalidId
from datetime import datetime
from collections import defaultdict

from models.expense import Expense, ExpenseCategory
from models.trip import Trip
from models.user import User
from schemas.expense import (
    CreateExpenseRequest,
    UpdateExpenseRequest,
    ExpenseResponse,
    MarkSplitPaidRequest,
    ExpenseSummary,
    TripExpenseSummaryResponse
)
from dependencies.auth import get_current_user
from utils.logging_config import logger

router = APIRouter()


@router.post("", response_model=ExpenseResponse, status_code=status.HTTP_201_CREATED)
async def create_expense(
    expense_data: CreateExpenseRequest,
    current_user: User = Depends(get_current_user)
):
    """Create a new expense (requires authentication)"""
    logger.info(f"[CREATE_EXPENSE] Creating expense for trip {expense_data.trip_id} by {current_user.email}")
    
    try:
        # Verify trip exists and user has access
        trip = await Trip.get(ObjectId(expense_data.trip_id))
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
    
    # Verify user is owner or participant
    # (You can extend this to check participant table)
    if trip.owner_id != str(current_user.id):
        # Could add participant check here
        pass
    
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
    
    expenses = await Expense.find({"trip_id": trip_id}).to_list()
    
    # Calculate totals
    total_amount = sum(e.amount for e in expenses)
    currency = expenses[0].currency if expenses else "USD"
    
    # Group by category
    category_summary = defaultdict(lambda: {"total": 0, "count": 0})
    for expense in expenses:
        category_summary[expense.category]["total"] += expense.amount
        category_summary[expense.category]["count"] += 1
    
    # Calculate outstanding (unpaid splits)
    outstanding = 0
    for expense in expenses:
        for split in expense.split_between:
            if not split.paid:
                outstanding += split.amount
    
    by_category = [
        ExpenseSummary(
            category=cat,
            total=round(data["total"], 2),
            count=data["count"],
            currency=currency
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
    
    logger.info(f"[GET_EXPENSE_SUMMARY] Total: {total_amount}, Outstanding: {outstanding}, Budget: {trip_budget}")
    
    return TripExpenseSummaryResponse(
        total_expenses=round(total_amount, 2),
        currency=currency,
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
    
    # Get all expenses for the trip
    expenses = await Expense.find({"trip_id": trip_id}).to_list()
    
    if not expenses:
        return {
            "trip_id": trip_id,
            "trip_name": trip.name,
            "currency": "USD",
            "settlements": [],
            "balances": {},
            "total_expenses": 0,
            "is_settled": True
        }
    
    # Calculate net balance for each participant
    # balance = amount paid - amount owed
    balances = defaultdict(float)
    currency = expenses[0].currency
    
    for expense in expenses:
        # Person who paid gets credited
        balances[expense.paid_by] += expense.amount
        
        # People who owe get debited
        for split in expense.split_between:
            balances[split.participant_id] -= split.amount
    
    # Separate creditors (positive balance) and debtors (negative balance)
    creditors = {k: v for k, v in balances.items() if v > 0.01}  # Small threshold for float precision
    debtors = {k: abs(v) for k, v in balances.items() if v < -0.01}
    
    # Calculate optimal settlements (minimize number of transactions)
    settlements = []
    
    # Convert to lists for easier manipulation
    creditor_list = [[person, amount] for person, amount in creditors.items()]
    debtor_list = [[person, amount] for person, amount in debtors.items()]
    
    # Greedy algorithm for settlement
    while creditor_list and debtor_list:
        creditor_id, creditor_amount = creditor_list[0]
        debtor_id, debtor_amount = debtor_list[0]
        
        # Transfer amount is minimum of what's owed and what's credited
        transfer_amount = min(creditor_amount, debtor_amount)
        
        settlements.append({
            "from_participant": debtor_id,
            "to_participant": creditor_id,
            "amount": round(transfer_amount, 2),
            "currency": currency
        })
        
        # Update balances
        creditor_list[0][1] -= transfer_amount
        debtor_list[0][1] -= transfer_amount
        
        # Remove if balance is settled
        if creditor_list[0][1] < 0.01:
            creditor_list.pop(0)
        if debtor_list[0][1] < 0.01:
            debtor_list.pop(0)
    
    total_expenses = sum(e.amount for e in expenses)
    is_settled = len(settlements) == 0
    
    # Round balances for display
    display_balances = {k: round(v, 2) for k, v in balances.items()}
    
    logger.info(f"[GET_SETTLEMENT] OK {len(settlements)} settlements calculated")
    
    return {
        "trip_id": trip_id,
        "trip_name": trip.name,
        "currency": currency,
        "settlements": settlements,
        "balances": display_balances,
        "total_expenses": round(total_expenses, 2),
        "is_settled": is_settled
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
    
    # Update fields
    update_data = expense_data.model_dump(exclude_unset=True)
    if "split_between" in update_data:
        update_data["split_between"] = [split.model_dump() for split in expense_data.split_between]
    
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
    
    expenses = await Expense.find({"trip_id": trip_id}).sort("+date").to_list()
    
    if not expenses:
        return {
            "total_spent": 0,
            "currency": "USD",
            "budget": trip.budget,
            "by_category": [],
            "daily_spending": [],
            "top_expenses": [],
            "average_daily": 0,
            "days_tracked": 0
        }
    
    # Calculate totals
    total_spent = sum(e.amount for e in expenses)
    currency = expenses[0].currency if expenses else "USD"
    
    # Category breakdown for pie chart
    category_totals = defaultdict(float)
    for expense in expenses:
        category_totals[expense.category] += expense.amount
    
    by_category = [
        {
            "category": cat,
            "amount": round(amount, 2),
            "percentage": round((amount / total_spent) * 100, 2) if total_spent > 0 else 0
        }
        for cat, amount in category_totals.items()
    ]
    
    # Daily spending for line chart
    daily_totals = defaultdict(float)
    for expense in expenses:
        date_str = expense.date.strftime("%Y-%m-%d") if expense.date else "Unknown"
        daily_totals[date_str] += expense.amount
    
    daily_spending = [
        {"date": date, "amount": round(amount, 2)}
        for date, amount in sorted(daily_totals.items())
    ]
    
    # Top 5 expenses
    sorted_expenses = sorted(expenses, key=lambda e: e.amount, reverse=True)
    top_expenses = [
        {
            "id": str(e.id),
            "title": e.title,
            "amount": round(e.amount, 2),
            "category": e.category,
            "date": e.date.isoformat() if e.date else None
        }
        for e in sorted_expenses[:5]
    ]
    
    # Calculate average daily spending
    days_tracked = len(daily_totals)
    average_daily = round(total_spent / days_tracked, 2) if days_tracked > 0 else 0
    
    logger.info(f"[EXPENSE_ANALYTICS] OK Total: {total_spent}, Categories: {len(by_category)}, Days: {days_tracked}")
    
    return {
        "total_spent": round(total_spent, 2),
        "currency": currency,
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
    
    await expense.delete()
    logger.info(f"[DELETE_EXPENSE] OK Expense deleted: {expense_id}")
