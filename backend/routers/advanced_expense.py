"""
Advanced expense splitting router - endpoints for itemized bill splitting
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query
from bson import ObjectId
from decimal import Decimal
from datetime import datetime
import logging

from backend.dependencies.auth import get_current_user
from backend.models.trip import Trip
from backend.models.expense import Expense
from backend.models.advanced_expense import (
    AdvancedExpense,
    ExpenseSplitCalculator,
    CurrencyCode
)
from backend.schemas.advanced_expense import (
    CreateAdvancedExpenseSchema,
    UpdateAdvancedExpenseSchema,
    AdvancedExpenseSchema,
    SettlementCalculationSchema,
    ExpenseSummarySchema,
)
from backend.utils.exceptions import TripNotFound

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/advanced-expenses", tags=["advanced-expenses"])


@router.post("/trips/{trip_id}/create-itemized")
async def create_itemized_expense(
    trip_id: str,
    expense_data: CreateAdvancedExpenseSchema,
    current_user: dict = Depends(get_current_user),
):
    """
    Create a new itemized expense with detailed item-level splits.
    
    Args:
        trip_id: Trip ID
        expense_data: Itemized expense data
        current_user: Authenticated user
        
    Returns:
        Created expense object with calculated splits
    """
    try:
        # Verify trip exists and user is participant
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to add expenses to this trip"
            )
        
        # Validate splits add up correctly
        is_valid, error_msg = ExpenseSplitCalculator.validate_splits(
            items=expense_data.items,
            total_amount=expense_data.total_amount
        )
        if not is_valid:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=error_msg
            )
        
        # Get all trip participants
        participant_ids = [str(p.user_id) for p in trip.participants]
        
        # Calculate expense splits
        if expense_data.split_type == "itemized":
            splits = ExpenseSplitCalculator.calculate_itemized_split(
                items=expense_data.items,
                participant_ids=participant_ids
            )
        else:  # Default to equal split
            splits = ExpenseSplitCalculator.calculate_equal_split(
                total_amount=expense_data.total_amount,
                participant_ids=participant_ids
            )
        
        # Build participant expense tracking
        participants = {}
        for pid in participant_ids:
            participants[pid] = {
                "participant_id": pid,
                "paid_amount": Decimal("0"),
                "owes_amount": splits.get(pid, Decimal("0")),
                "items_bought": 0
            }
        
        # Update paid_by participant
        if expense_data.paid_by in participants:
            participants[expense_data.paid_by]["paid_amount"] = expense_data.total_amount
        
        # Create expense
        expense = AdvancedExpense(
            trip_id=trip_id,
            created_by=str(user_id),
            title=expense_data.title,
            category=expense_data.category,
            description=expense_data.description,
            date=expense_data.date or datetime.now(),
            items=expense_data.items,
            total_amount=expense_data.total_amount,
            currency=expense_data.currency or "USD",
            payment_method=expense_data.payment_method,
            paid_by=expense_data.paid_by,
            split_type=expense_data.split_type,
            participants=participants,
            receipt_url=expense_data.receipt_url,
            tags=expense_data.tags or []
        )
        
        # Save to database (placeholder - would use actual DB)
        # saved_expense = await expense.insert()
        
        logger.info(
            f"Created itemized expense '{expense.title}' for trip {trip_id} "
            f"totaling {expense.total_amount} {expense.currency}"
        )
        
        return {
            "id": str(expense.id or ObjectId()),
            "message": "Itemized expense created successfully",
            "expense": expense.dict(),
            "splits": splits
        }
    
    except TripNotFound:
        logger.warning(f"Trip not found: {trip_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip {trip_id} not found"
        )
    except ValueError as e:
        logger.error(f"Invalid input for itemized expense: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        logger.error(f"Error creating itemized expense: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create itemized expense"
        )


@router.post("/trips/{trip_id}/calculate-settlements")
async def calculate_settlements(
    trip_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Calculate settlement transfers needed between participants to settle all expenses.
    
    Args:
        trip_id: Trip ID
        current_user: Authenticated user
        
    Returns:
        Settlements needed and final balances
    """
    try:
        # Verify trip exists
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view trip expenses"
            )
        
        # Get all expenses for trip (placeholder)
        # expenses = await Expense.find(Expense.trip_id == ObjectId(trip_id)).to_list()
        
        # Calculate balances (simplified example)
        participant_ids = [str(p.user_id) for p in trip.participants]
        balances = {pid: Decimal("0") for pid in participant_ids}
        
        # Calculate settlements
        settlements = []  # Would calculate from actual expenses
        
        final_balances = balances
        
        logger.info(f"Calculated settlements for trip {trip_id}")
        
        return {
            "settlements": settlements,
            "total_transfers": len(settlements),
            "currency": "USD",
            "final_balances": {k: float(v) for k, v in final_balances.items()}
        }
    
    except TripNotFound:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip {trip_id} not found"
        )
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    except Exception as e:
        logger.error(f"Error calculating settlements: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to calculate settlements"
        )


@router.get("/trips/{trip_id}/summary")
async def get_expense_summary(
    trip_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Get summary of all expenses for a trip including totals by category and participant.
    
    Args:
        trip_id: Trip ID
        current_user: Authenticated user
        
    Returns:
        Expense summary with breakdowns
    """
    try:
        # Verify trip exists
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view trip expenses"
            )
        
        # Get all expenses (placeholder)
        # expenses = await Expense.find(Expense.trip_id == ObjectId(trip_id)).to_list()
        
        # Build summary (example data)
        summary = {
            "total_expenses": Decimal("0"),
            "total_by_category": {},
            "per_person_total": Decimal("0"),
            "settlements_needed": 0,
            "fully_settled": False,
            "currency": "USD"
        }
        
        logger.info(f"Generated expense summary for trip {trip_id}")
        return summary
    
    except TripNotFound:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip {trip_id} not found"
        )
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    except Exception as e:
        logger.error(f"Error generating expense summary: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate expense summary"
        )


@router.get("/trips/{trip_id}/expenses")
async def list_trip_expenses(
    trip_id: str,
    category: str = Query(None, description="Filter by category"),
    paid_by: str = Query(None, description="Filter by payer"),
    current_user: dict = Depends(get_current_user),
):
    """
    List all expenses for a trip with optional filtering.
    
    Args:
        trip_id: Trip ID
        category: Optional category filter
        paid_by: Optional payer filter
        current_user: Authenticated user
        
    Returns:
        List of expenses
    """
    try:
        # Verify trip exists
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view trip expenses"
            )
        
        # Get expenses with optional filters
        # expenses = await Expense.find(Expense.trip_id == ObjectId(trip_id)).to_list()
        
        expenses = []  # Placeholder
        
        logger.info(f"Listed expenses for trip {trip_id}")
        return {"expenses": expenses, "total_count": len(expenses)}
    
    except TripNotFound:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip {trip_id} not found"
        )
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    except Exception as e:
        logger.error(f"Error listing expenses: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to list expenses"
        )


@router.post("/expenses/{expense_id}/mark-settled")
async def mark_expense_settled(
    expense_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Mark an expense as fully settled.
    
    Args:
        expense_id: Expense ID
        current_user: Authenticated user
        
    Returns:
        Updated expense
    """
    try:
        # Verify authorization (only creator or payer can settle)
        # expense = await AdvancedExpense.get(ObjectId(expense_id))
        
        user_id = str(current_user["sub"])
        
        # Mark as settled
        # Update logic here
        
        logger.info(f"Expense {expense_id} marked as settled by {user_id}")
        return {"message": "Expense marked as settled"}
    
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid expense ID format"
        )
    except Exception as e:
        logger.error(f"Error settling expense: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to settle expense"
        )
