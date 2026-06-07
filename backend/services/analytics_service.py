"""
Analytics service for trip spending analysis and insights
"""

from datetime import datetime
from typing import Dict, List, Optional, Tuple
from decimal import Decimal
from collections import defaultdict
from enum import Enum


class TimeRange(str, Enum):
    """Time range for analytics"""
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"
    ALL = "all"


class AnalyticsService:
    """Service for generating trip analytics and insights"""
    
    @staticmethod
    def calculate_spending_by_category(
        expenses: List[Dict],
        currency: str = "USD"
    ) -> Dict[str, Decimal]:
        """
        Calculate total spending broken down by category.
        
        Args:
            expenses: List of expense dictionaries
            currency: Currency code
            
        Returns:
            Dict mapping category to total spent
        """
        spending = defaultdict(Decimal)
        
        for expense in expenses:
            category = expense.get("category", "Other")
            amount = Decimal(str(expense.get("amount", 0)))
            spending[category] += amount
        
        return dict(spending)
    
    @staticmethod
    def calculate_spending_by_person(
        expenses: List[Dict],
        participants: List[Dict]
    ) -> Dict[str, Dict]:
        """
        Calculate spending by person including paid_amount and owes_amount.
        
        Args:
            expenses: List of expense dictionaries
            participants: List of participant dictionaries
            
        Returns:
            Dict mapping participant_id to {paid, owes, balance}
        """
        spending = {}
        
        for participant in participants:
            pid = participant["id"]
            spending[pid] = {
                "participant_id": pid,
                "name": participant.get("name", ""),
                "paid_amount": Decimal("0"),
                "owes_amount": Decimal("0"),
                "expenses_count": 0,
                "balance": Decimal("0")  # Positive = owed money, Negative = owes money
            }
        
        for expense in expenses:
            paid_by = expense.get("paid_by")
            participants_dict = expense.get("participants", {})
            
            # Add to paid amount
            if paid_by in spending:
                amount = Decimal(str(expense.get("amount", 0)))
                spending[paid_by]["paid_amount"] += amount
                spending[paid_by]["expenses_count"] += 1
            
            # Calculate who owes what
            for pid, share_data in participants_dict.items():
                if pid in spending:
                    owes = Decimal(str(share_data.get("owes_amount", 0)))
                    spending[pid]["owes_amount"] += owes
        
        # Calculate balances
        for pid, data in spending.items():
            data["balance"] = data["paid_amount"] - data["owes_amount"]
        
        return spending
    
    @staticmethod
    def calculate_budget_status(
        expenses: List[Dict],
        budget_limit: Decimal,
        currency: str = "USD"
    ) -> Dict:
        """
        Calculate budget status and remaining balance.
        
        Args:
            expenses: List of expenses
            budget_limit: Total budget limit
            currency: Currency code
            
        Returns:
            Budget status including remaining, percentage used, etc.
        """
        total_spent = sum(Decimal(str(e.get("amount", 0))) for e in expenses)
        remaining = budget_limit - total_spent
        percentage_used = (total_spent / budget_limit * 100) if budget_limit > 0 else 0
        
        return {
            "budget_limit": budget_limit,
            "total_spent": total_spent,
            "remaining": remaining,
            "percentage_used": float(percentage_used),
            "is_over_budget": total_spent > budget_limit,
            "overage_amount": total_spent - budget_limit if total_spent > budget_limit else Decimal("0"),
            "currency": currency
        }
    
    @staticmethod
    def calculate_average_spending(
        expenses: List[Dict],
        trip_duration_days: int = 1
    ) -> Dict:
        """
        Calculate average daily and per-person spending.
        
        Args:
            expenses: List of expenses
            trip_duration_days: Number of days in trip
            
        Returns:
            Average spending metrics
        """
        if not expenses:
            return {
                "total_spending": Decimal("0"),
                "daily_average": Decimal("0"),
                "transaction_count": 0,
                "average_per_transaction": Decimal("0")
            }
        
        total_spending = sum(Decimal(str(e.get("amount", 0))) for e in expenses)
        transaction_count = len(expenses)
        daily_average = total_spending / trip_duration_days if trip_duration_days > 0 else Decimal("0")
        avg_per_transaction = total_spending / transaction_count if transaction_count > 0 else Decimal("0")
        
        return {
            "total_spending": total_spending,
            "daily_average": daily_average,
            "transaction_count": transaction_count,
            "average_per_transaction": avg_per_transaction
        }
    
    @staticmethod
    def calculate_spending_trends(
        expenses: List[Dict],
        time_range: TimeRange = TimeRange.DAILY
    ) -> Dict[str, Decimal]:
        """
        Calculate spending trends over time.
        
        Args:
            expenses: List of expenses with date field
            time_range: Group by day, week, month, or all
            
        Returns:
            Dict mapping date/period to spending amount
        """
        trends = defaultdict(Decimal)
        
        for expense in expenses:
            date_str = expense.get("date", datetime.now().isoformat())
            amount = Decimal(str(expense.get("amount", 0)))
            
            try:
                date = datetime.fromisoformat(date_str.replace('Z', '+00:00')).date()
            except (ValueError, AttributeError):
                continue
            
            if time_range == TimeRange.DAILY:
                key = str(date)
            elif time_range == TimeRange.WEEKLY:
                key = f"{date.year}-W{date.isocalendar()[1]}"
            elif time_range == TimeRange.MONTHLY:
                key = f"{date.year}-{date.month:02d}"
            else:  # ALL
                key = "total"
            
            trends[key] += amount
        
        return dict(trends)
    
    @staticmethod
    def get_top_categories(
        expenses: List[Dict],
        limit: int = 5
    ) -> List[Dict]:
        """
        Get top spending categories.
        
        Args:
            expenses: List of expenses
            limit: Max number of categories to return
            
        Returns:
            List of {category, amount, percentage} sorted by amount
        """
        category_spending = AnalyticsService.calculate_spending_by_category(expenses)
        total = sum(category_spending.values())
        
        top_cats = sorted(
            category_spending.items(),
            key=lambda x: x[1],
            reverse=True
        )[:limit]
        
        result = []
        for category, amount in top_cats:
            percentage = (amount / total * 100) if total > 0 else 0
            result.append({
                "category": category,
                "amount": amount,
                "percentage": float(percentage)
            })
        
        return result
    
    @staticmethod
    def calculate_settlement_summary(
        expenses: List[Dict],
        participants: List[Dict]
    ) -> Dict:
        """
        Generate summary of who owes whom.
        
        Args:
            expenses: List of expenses
            participants: List of participants
            
        Returns:
            Settlement summary with required transfers
        """
        spending = AnalyticsService.calculate_spending_by_person(expenses, participants)
        
        # Calculate net balances
        balances = {}
        total_spent = Decimal("0")
        
        for pid, data in spending.items():
            balance = data["balance"]
            balances[pid] = {
                "participant_id": pid,
                "name": data["name"],
                "balance": balance,
                "status": "owed" if balance > 0 else "owes" if balance < 0 else "settled"
            }
            total_spent += data["paid_amount"]
        
        # Sort by balance
        balanced_list = sorted(
            balances.values(),
            key=lambda x: x["balance"],
            reverse=True
        )
        
        # Count settled vs unsettled
        settled_count = sum(1 for b in balanced_list if b["balance"] == 0)
        unsettled_count = len(balanced_list) - settled_count
        
        return {
            "balances": balanced_list,
            "total_spent": total_spent,
            "settled_count": settled_count,
            "unsettled_count": unsettled_count,
            "fully_settled": unsettled_count == 0
        }
    
    @staticmethod
    def generate_full_report(
        trip_id: str,
        trip_name: str,
        expenses: List[Dict],
        participants: List[Dict],
        budget_limit: Optional[Decimal] = None,
        trip_duration_days: int = 1
    ) -> Dict:
        """
        Generate comprehensive analytics report for entire trip.
        
        Args:
            trip_id: Trip ID
            trip_name: Trip name
            expenses: List of all expenses
            participants: List of participants
            budget_limit: Optional budget limit
            trip_duration_days: Duration of trip
            
        Returns:
            Complete analytics report
        """
        report = {
            "trip_id": trip_id,
            "trip_name": trip_name,
            "generated_at": datetime.now().isoformat(),
            "summary": {
                "total_expenses": len(expenses),
                "total_participants": len(participants)
            }
        }
        
        # Basic spending info
        avg_spending = AnalyticsService.calculate_average_spending(expenses, trip_duration_days)
        report["spending"] = {
            "total": avg_spending["total_spending"],
            "daily_average": avg_spending["daily_average"],
            "per_transaction_average": avg_spending["average_per_transaction"]
        }
        
        # Breakdown by category
        report["by_category"] = {
            "breakdown": AnalyticsService.calculate_spending_by_category(expenses),
            "top_categories": AnalyticsService.get_top_categories(expenses)
        }
        
        # Per-person analysis
        report["by_person"] = AnalyticsService.calculate_spending_by_person(expenses, participants)
        
        # Trends
        report["trends"] = {
            "daily": AnalyticsService.calculate_spending_trends(expenses, TimeRange.DAILY),
            "by_week": AnalyticsService.calculate_spending_trends(expenses, TimeRange.WEEKLY)
        }
        
        # Budget tracking
        if budget_limit:
            report["budget"] = AnalyticsService.calculate_budget_status(
                expenses,
                budget_limit
            )
        
        # Settlement status
        report["settlements"] = AnalyticsService.calculate_settlement_summary(expenses, participants)
        
        return report
