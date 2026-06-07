"""
Analytics router - endpoints for trip spending analysis and insights
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query
from bson import ObjectId
from decimal import Decimal
import logging

from backend.dependencies.auth import get_current_user
from backend.models.trip import Trip
from backend.services.analytics_service import AnalyticsService, TimeRange
from backend.utils.exceptions import TripNotFound

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/trips/{trip_id}/overview")
async def get_analytics_overview(
    trip_id: str,
    current_user: dict = Depends(get_current_user),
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
        # Verify trip exists
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view trip analytics"
            )
        
        # Get expenses (placeholder - would fetch from database)
        expenses = []  # Would fetch from Expense model
        
        # Get trip duration
        trip_duration = 1
        if trip.start_date and trip.end_date:
            trip_duration = (trip.end_date - trip.start_date).days + 1
        
        # Build participant list
        participants = [
            {
                "id": str(p.user_id),
                "name": p.user.username if hasattr(p, "user") else f"Participant {i}",
            }
            for i, p in enumerate(trip.participants)
        ]
        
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
    current_user: dict = Depends(get_current_user),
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
        # Verify trip exists
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        # Verify authorization
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view trip analytics"
            )
        
        # Get expenses (placeholder)
        expenses = []  # Would fetch from database
        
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
    current_user: dict = Depends(get_current_user),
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
        # Verify trip exists
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        # Verify authorization
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view trip analytics"
            )
        
        # Get expenses (placeholder)
        expenses = []  # Would fetch from database
        
        # Build participant list
        participants = [
            {
                "id": str(p.user_id),
                "name": p.user.username if hasattr(p, "user") else f"Participant {i}",
            }
            for i, p in enumerate(trip.participants)
        ]
        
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
    current_user: dict = Depends(get_current_user),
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
        # Verify trip exists
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        # Verify authorization
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view trip analytics"
            )
        
        # Get expenses (placeholder)
        expenses = []  # Would fetch from database
        
        if not budget_limit:
            return {
                "trip_id": trip_id,
                "has_budget": False,
                "message": "No budget limit set"
            }
        
        # Calculate budget status
        budget_decimal = Decimal(str(budget_limit))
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
    current_user: dict = Depends(get_current_user),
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
        # Verify trip exists
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        # Verify authorization
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view trip analytics"
            )
        
        # Get expenses (placeholder)
        expenses = []  # Would fetch from database
        
        # Build participant list
        participants = [
            {
                "id": str(p.user_id),
                "name": p.user.username if hasattr(p, "user") else f"Participant {i}",
            }
            for i, p in enumerate(trip.participants)
        ]
        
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
    current_user: dict = Depends(get_current_user),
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
        # Verify trip exists
        trip = await Trip.get(ObjectId(trip_id))
        if not trip:
            raise TripNotFound(f"Trip {trip_id} not found")
        
        # Verify authorization
        user_id = ObjectId(current_user["sub"])
        is_participant = any(str(p.user_id) == str(user_id) for p in trip.participants)
        
        if not is_participant and str(trip.created_by) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view trip analytics"
            )
        
        # Get expenses (placeholder)
        expenses = []  # Would fetch from database
        
        # Get trip duration
        trip_duration = 1
        if trip.start_date and trip.end_date:
            trip_duration = (trip.end_date - trip.start_date).days + 1
        
        # Build participant list
        participants = [
            {
                "id": str(p.user_id),
                "name": p.user.username if hasattr(p, "user") else f"Participant {i}",
            }
            for i, p in enumerate(trip.participants)
        ]
        
        # Generate full report
        budget_decimal = Decimal(str(budget_limit)) if budget_limit else None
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
