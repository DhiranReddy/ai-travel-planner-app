"""
Analytics router - endpoints for trip spending analysis and insights
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query
from bson import ObjectId
from bson.errors import InvalidId
from decimal import Decimal
import logging

from backend.dependencies.auth import get_current_user
from backend.models.trip import Trip
from backend.models.user import User
from backend.models.participant import Participant, ParticipantStatus
from backend.models.expense import Expense
from backend.services.analytics_service import AnalyticsService
from backend.utils.exceptions import TripNotFound

logger = logging.getLogger(__name__)
router = APIRouter()


async def _load_analytics_context(trip_id: str, current_user: User):
    """Load an authorized trip, participants, and normalized persisted expenses."""
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid trip ID format") from exc
    if not trip:
        raise TripNotFound(f"Trip {trip_id} not found")

    participant_docs = await Participant.find({
        "trip_id": str(trip.id),
        "status": ParticipantStatus.ACCEPTED.value,
    }).to_list()
    is_participant = any(
        participant.user_id == str(current_user.id)
        and participant.status == ParticipantStatus.ACCEPTED
        for participant in participant_docs
    )
    if trip.owner_id != str(current_user.id) and not is_participant:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view trip analytics")

    expense_docs = await Expense.find({"trip_id": str(trip.id)}).to_list()
    expenses = []
    for expense in expense_docs:
        expenses.append({
            **expense.to_dict(),
            "category": expense.category.value,
            "participants": {
                split.participant_id: {"owes_amount": split.amount}
                for split in expense.split_between
            },
        })

    # Expenses store canonical ids: the owner's user id, and the participant record id for members.
    owner = current_user if trip.owner_id == str(current_user.id) else await User.get(ObjectId(trip.owner_id))
    participants = [{"id": trip.owner_id, "name": (owner.name if owner else None) or trip.owner_email}]
    participants += [
        {"id": str(participant.id), "name": participant.name or participant.email}
        for participant in participant_docs
        if participant.user_id != trip.owner_id
    ]

    return trip, participants, expenses


@router.get("/trips/{trip_id}/overview")
async def get_analytics_overview(
    trip_id: str,
    current_user: User = Depends(get_current_user),
):
    """
    Get spending overview for a trip.
    
    Args:
        trip_id: Trip ID
        current_user: Authenticated user
        
    Returns:
        Overview with total spending, daily average, per-person breakdown
    """
    try:
        trip, participants, expenses = await _load_analytics_context(trip_id, current_user)
        
        # Get trip duration
        trip_duration = 1
        if trip.start_date and trip.end_date:
            trip_duration = (trip.end_date - trip.start_date).days + 1
        
        
        # Calculate analytics
        avg_spending = AnalyticsService.calculate_average_spending(expenses, trip_duration)
        category_breakdown = AnalyticsService.calculate_spending_by_category(expenses)
        person_breakdown = AnalyticsService.calculate_spending_by_person(expenses, participants)
        
        logger.info(f"Generated analytics overview for trip {trip_id}")
        
        return {
            "trip_id": trip_id,
            "trip_name": trip.name,
            "duration_days": trip_duration,
            "spending": {
                "total": str(avg_spending["total_spending"]),
                "daily_average": str(avg_spending["daily_average"]),
                "per_transaction": str(avg_spending["average_per_transaction"]),
                "transaction_count": avg_spending["transaction_count"]
            },
            "by_category": {cat: str(amt) for cat, amt in category_breakdown.items()},
            "by_person": person_breakdown,
            "currency": "USD"
        }
    
    except HTTPException:
        raise
    except TripNotFound:
        logger.warning(f"Trip not found: {trip_id}")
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
        logger.error(f"Error generating analytics overview: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate analytics"
        )


@router.get("/trips/{trip_id}/spending-by-category")
async def get_spending_by_category(
    trip_id: str,
    current_user: User = Depends(get_current_user),
):
    """
    Get spending breakdown by expense category.
    
    Args:
        trip_id: Trip ID
        current_user: Authenticated user
        
    Returns:
        Category breakdown with top categories
    """
    try:
        _, _, expenses = await _load_analytics_context(trip_id, current_user)
        
        # Calculate category breakdown
        category_breakdown = AnalyticsService.calculate_spending_by_category(expenses)
        top_categories = AnalyticsService.get_top_categories(expenses, limit=10)
        
        logger.info(f"Retrieved spending by category for trip {trip_id}")
        
        return {
            "trip_id": trip_id,
            "all_categories": {cat: str(amt) for cat, amt in category_breakdown.items()},
            "top_categories": [
                {
                    "category": cat_data["category"],
                    "amount": str(cat_data["amount"]),
                    "percentage": cat_data["percentage"]
                }
                for cat_data in top_categories
            ],
            "currency": "USD"
        }
    
    except HTTPException:
        raise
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
        logger.error(f"Error getting spending by category: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve category breakdown"
        )


@router.get("/trips/{trip_id}/spending-by-person")
async def get_spending_by_person(
    trip_id: str,
    current_user: User = Depends(get_current_user),
):
    """
    Get per-person spending breakdown.
    
    Args:
        trip_id: Trip ID
        current_user: Authenticated user
        
    Returns:
        Per-person spending with paid amounts and balances
    """
    try:
        _, participants, expenses = await _load_analytics_context(trip_id, current_user)
        
        # Calculate person breakdown
        person_breakdown = AnalyticsService.calculate_spending_by_person(expenses, participants)
        
        logger.info(f"Retrieved per-person spending for trip {trip_id}")
        
        return {
            "trip_id": trip_id,
            "participants": [
                {
                    "participant_id": pid,
                    "name": data["name"],
                    "paid_amount": str(data["paid_amount"]),
                    "owes_amount": str(data["owes_amount"]),
                    "balance": str(data["balance"]),
                    "expenses_count": data["expenses_count"]
                }
                for pid, data in person_breakdown.items()
            ],
            "currency": "USD"
        }
    
    except HTTPException:
        raise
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
        logger.error(f"Error getting per-person spending: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve per-person breakdown"
        )


@router.get("/trips/{trip_id}/budget-status")
async def get_budget_status(
    trip_id: str,
    budget_limit: float = Query(None, gt=0, description="Budget limit in USD"),
    current_user: User = Depends(get_current_user),
):
    """
    Get budget status for a trip.
    
    Args:
        trip_id: Trip ID
        budget_limit: Optional budget limit
        current_user: Authenticated user
        
    Returns:
        Budget status with spending vs limit
    """
    try:
        trip, _, expenses = await _load_analytics_context(trip_id, current_user)
        
        effective_budget = budget_limit or trip.budget
        if not effective_budget:
            return {
                "trip_id": trip_id,
                "has_budget": False,
                "message": "No budget limit set"
            }
        
        # Calculate budget status
        budget_decimal = Decimal(str(effective_budget))
        budget_status = AnalyticsService.calculate_budget_status(expenses, budget_decimal)
        
        logger.info(f"Retrieved budget status for trip {trip_id}")
        
        return {
            "trip_id": trip_id,
            "has_budget": True,
            "budget_limit": str(budget_status["budget_limit"]),
            "total_spent": str(budget_status["total_spent"]),
            "remaining": str(budget_status["remaining"]),
            "percentage_used": budget_status["percentage_used"],
            "is_over_budget": budget_status["is_over_budget"],
            "overage_amount": str(budget_status.get("overage_amount", 0)),
            "currency": budget_status["currency"]
        }
    
    except HTTPException:
        raise
    except TripNotFound:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Trip {trip_id} not found"
        )
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format or budget limit"
        )
    except Exception as e:
        logger.error(f"Error getting budget status: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve budget status"
        )


@router.get("/trips/{trip_id}/settlements-summary")
async def get_settlements_summary(
    trip_id: str,
    current_user: User = Depends(get_current_user),
):
    """
    Get summary of settlement status.
    
    Args:
        trip_id: Trip ID
        current_user: Authenticated user
        
    Returns:
        Settlement summary with who owes whom
    """
    try:
        _, participants, expenses = await _load_analytics_context(trip_id, current_user)
        
        # Calculate settlements
        settlement_summary = AnalyticsService.calculate_settlement_summary(expenses, participants)
        
        logger.info(f"Retrieved settlements summary for trip {trip_id}")
        
        return {
            "trip_id": trip_id,
            "balances": [
                {
                    "participant_id": bal["participant_id"],
                    "name": bal["name"],
                    "balance": str(bal["balance"]),
                    "status": bal["status"]
                }
                for bal in settlement_summary["balances"]
            ],
            "total_spent": str(settlement_summary["total_spent"]),
            "settled_count": settlement_summary["settled_count"],
            "unsettled_count": settlement_summary["unsettled_count"],
            "fully_settled": settlement_summary["fully_settled"],
            "currency": "USD"
        }
    
    except HTTPException:
        raise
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
        logger.error(f"Error getting settlements summary: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to retrieve settlements summary"
        )


@router.get("/trips/{trip_id}/full-report")
async def get_full_analytics_report(
    trip_id: str,
    budget_limit: float = Query(None, gt=0),
    current_user: User = Depends(get_current_user),
):
    """
    Get comprehensive analytics report for trip.
    
    Args:
        trip_id: Trip ID
        budget_limit: Optional budget limit
        current_user: Authenticated user
        
    Returns:
        Full analytics report
    """
    try:
        trip, participants, expenses = await _load_analytics_context(trip_id, current_user)
        
        # Get trip duration
        trip_duration = 1
        if trip.start_date and trip.end_date:
            trip_duration = (trip.end_date - trip.start_date).days + 1
        
        # Generate full report
        effective_budget = budget_limit or trip.budget
        budget_decimal = Decimal(str(effective_budget)) if effective_budget else None
        report = AnalyticsService.generate_full_report(
            trip_id=trip_id,
            trip_name=trip.name,
            expenses=expenses,
            participants=participants,
            budget_limit=budget_decimal,
            trip_duration_days=trip_duration
        )
        
        logger.info(f"Generated full analytics report for trip {trip_id}")
        
        return report
    
    except HTTPException:
        raise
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
        logger.error(f"Error generating full report: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate analytics report"
        )
