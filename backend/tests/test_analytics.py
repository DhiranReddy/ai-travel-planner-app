"""
Tests for analytics functionality
"""

import pytest
from decimal import Decimal
from datetime import datetime, timedelta

from backend.services.analytics_service import AnalyticsService, TimeRange


class TestAnalyticsService:
    """Tests for analytics service calculations"""
    
    def test_calculate_spending_by_category(self):
        """Test spending breakdown by category"""
        expenses = [
            {"category": "Food", "amount": 50},
            {"category": "Food", "amount": 30},
            {"category": "Transport", "amount": 20},
            {"category": "Other", "amount": 10},
        ]
        
        breakdown = AnalyticsService.calculate_spending_by_category(expenses)
        
        assert breakdown["Food"] == Decimal("80")
        assert breakdown["Transport"] == Decimal("20")
        assert breakdown["Other"] == Decimal("10")
    
    def test_calculate_spending_by_category_empty(self):
        """Test category breakdown with empty expenses"""
        expenses = []
        
        breakdown = AnalyticsService.calculate_spending_by_category(expenses)
        
        assert breakdown == {}
    
    def test_calculate_spending_by_category_missing_category(self):
        """Test category breakdown with missing category field"""
        expenses = [
            {"amount": 50},  # No category
            {"category": "Food", "amount": 30},
        ]
        
        breakdown = AnalyticsService.calculate_spending_by_category(expenses)
        
        assert breakdown["Other"] == Decimal("50")
        assert breakdown["Food"] == Decimal("30")
    
    def test_calculate_spending_by_person(self):
        """Test per-person spending calculation"""
        expenses = [
            {
                "paid_by": "user1",
                "amount": 60,
                "participants": {
                    "user1": {"owes_amount": 20},
                    "user2": {"owes_amount": 20},
                    "user3": {"owes_amount": 20},
                }
            }
        ]
        
        participants = [
            {"id": "user1", "name": "Alice"},
            {"id": "user2", "name": "Bob"},
            {"id": "user3", "name": "Charlie"},
        ]
        
        breakdown = AnalyticsService.calculate_spending_by_person(expenses, participants)
        
        assert breakdown["user1"]["paid_amount"] == Decimal("60")
        assert breakdown["user1"]["owes_amount"] == Decimal("20")
        assert breakdown["user1"]["balance"] == Decimal("40")
        
        assert breakdown["user2"]["paid_amount"] == Decimal("0")
        assert breakdown["user2"]["owes_amount"] == Decimal("20")
        assert breakdown["user2"]["balance"] == Decimal("-20")
    
    def test_calculate_budget_status_within_budget(self):
        """Test budget status when spending is within budget"""
        expenses = [
            {"amount": 50},
            {"amount": 30},
            {"amount": 20},
        ]
        budget = Decimal("150")
        
        status = AnalyticsService.calculate_budget_status(expenses, budget)
        
        assert status["total_spent"] == Decimal("100")
        assert status["remaining"] == Decimal("50")
        assert status["percentage_used"] == pytest.approx(66.67, abs=0.1)
        assert status["is_over_budget"] is False
    
    def test_calculate_budget_status_over_budget(self):
        """Test budget status when spending exceeds budget"""
        expenses = [
            {"amount": 80},
            {"amount": 50},
        ]
        budget = Decimal("100")
        
        status = AnalyticsService.calculate_budget_status(expenses, budget)
        
        assert status["total_spent"] == Decimal("130")
        assert status["remaining"] == Decimal("-30")
        assert status["is_over_budget"] is True
        assert status["overage_amount"] == Decimal("30")
    
    def test_calculate_budget_status_exact(self):
        """Test budget status when spending equals budget"""
        expenses = [
            {"amount": 100},
        ]
        budget = Decimal("100")
        
        status = AnalyticsService.calculate_budget_status(expenses, budget)
        
        assert status["total_spent"] == Decimal("100")
        assert status["remaining"] == Decimal("0")
        assert status["percentage_used"] == pytest.approx(100.0)
        assert status["is_over_budget"] is False
    
    def test_calculate_average_spending(self):
        """Test average spending calculations"""
        expenses = [
            {"amount": 100},
            {"amount": 50},
            {"amount": 50},
        ]
        
        avg = AnalyticsService.calculate_average_spending(expenses, trip_duration_days=5)
        
        assert avg["total_spending"] == Decimal("200")
        assert avg["daily_average"] == Decimal("40")
        assert avg["transaction_count"] == 3
        assert avg["average_per_transaction"] == pytest.approx(Decimal("66.67"), abs=1)
    
    def test_calculate_average_spending_single_day(self):
        """Test average spending for single day trip"""
        expenses = [
            {"amount": 100},
        ]
        
        avg = AnalyticsService.calculate_average_spending(expenses, trip_duration_days=1)
        
        assert avg["total_spending"] == Decimal("100")
        assert avg["daily_average"] == Decimal("100")
    
    def test_calculate_average_spending_empty(self):
        """Test average spending with no expenses"""
        avg = AnalyticsService.calculate_average_spending([], trip_duration_days=5)
        
        assert avg["total_spending"] == Decimal("0")
        assert avg["daily_average"] == Decimal("0")
        assert avg["transaction_count"] == 0
    
    def test_calculate_spending_trends_daily(self):
        """Test spending trends by day"""
        expenses = [
            {"date": "2024-12-20T10:00:00Z", "amount": 50},
            {"date": "2024-12-20T14:00:00Z", "amount": 30},
            {"date": "2024-12-21T10:00:00Z", "amount": 60},
        ]
        
        trends = AnalyticsService.calculate_spending_trends(expenses, TimeRange.DAILY)
        
        assert trends["2024-12-20"] == Decimal("80")
        assert trends["2024-12-21"] == Decimal("60")
    
    def test_calculate_spending_trends_weekly(self):
        """Test spending trends by week"""
        expenses = [
            {"date": "2024-12-20T10:00:00Z", "amount": 50},
            {"date": "2024-12-25T10:00:00Z", "amount": 60},
            {"date": "2025-01-02T10:00:00Z", "amount": 40},
        ]
        
        trends = AnalyticsService.calculate_spending_trends(expenses, TimeRange.WEEKLY)
        
        assert len(trends) >= 2
    
    def test_get_top_categories(self):
        """Test retrieving top spending categories"""
        expenses = [
            {"category": "Food", "amount": 100},
            {"category": "Transport", "amount": 50},
            {"category": "Accommodation", "amount": 200},
            {"category": "Activity", "amount": 75},
            {"category": "Other", "amount": 25},
        ]
        
        top = AnalyticsService.get_top_categories(expenses, limit=3)
        
        assert len(top) == 3
        assert top[0]["category"] == "Accommodation"
        assert top[1]["category"] == "Food"
        assert top[2]["category"] == "Activity"
    
    def test_calculate_settlement_summary(self):
        """Test settlement summary calculation"""
        expenses = [
            {
                "paid_by": "user1",
                "amount": 60,
                "participants": {
                    "user1": {"owes_amount": 20},
                    "user2": {"owes_amount": 20},
                    "user3": {"owes_amount": 20},
                }
            }
        ]
        
        participants = [
            {"id": "user1", "name": "Alice"},
            {"id": "user2", "name": "Bob"},
            {"id": "user3", "name": "Charlie"},
        ]
        
        summary = AnalyticsService.calculate_settlement_summary(expenses, participants)
        
        assert len(summary["balances"]) == 3
        assert summary["total_spent"] == Decimal("60")
        assert summary["unsettled_count"] >= 0
        
        # Alice should be owed money
        alice = next((b for b in summary["balances"] if b["name"] == "Alice"), None)
        assert alice is not None
        assert alice["balance"] == Decimal("40")
    
    def test_generate_full_report(self):
        """Test full analytics report generation"""
        expenses = [
            {"category": "Food", "amount": 100, "date": "2024-12-20T10:00:00Z", "paid_by": "user1"},
            {"category": "Transport", "amount": 50, "date": "2024-12-21T10:00:00Z", "paid_by": "user2"},
        ]
        
        participants = [
            {"id": "user1", "name": "Alice"},
            {"id": "user2", "name": "Bob"},
        ]
        
        report = AnalyticsService.generate_full_report(
            trip_id="trip-123",
            trip_name="Test Trip",
            expenses=expenses,
            participants=participants,
            budget_limit=Decimal("500"),
            trip_duration_days=5
        )
        
        assert report["trip_id"] == "trip-123"
        assert report["trip_name"] == "Test Trip"
        assert "spending" in report
        assert "by_category" in report
        assert "by_person" in report
        assert "budget" in report
        assert "settlements" in report


class TestAnalyticsRouter:
    """Tests for analytics router endpoints"""
    
    @pytest.mark.asyncio
    async def test_get_analytics_overview(self):
        """Test analytics overview endpoint"""
        # Placeholder for integration test
        pass
    
    @pytest.mark.asyncio
    async def test_get_spending_by_category(self):
        """Test spending by category endpoint"""
        # Placeholder for integration test
        pass
    
    @pytest.mark.asyncio
    async def test_get_budget_status(self):
        """Test budget status endpoint"""
        # Placeholder for integration test
        pass


class TestAnalyticsEdgeCases:
    """Tests for edge cases in analytics"""
    
    def test_category_breakdown_with_zero_amounts(self):
        """Test category breakdown with zero amounts"""
        expenses = [
            {"category": "Food", "amount": 0},
            {"category": "Transport", "amount": 50},
        ]
        
        breakdown = AnalyticsService.calculate_spending_by_category(expenses)
        
        assert breakdown["Food"] == Decimal("0")
        assert breakdown["Transport"] == Decimal("50")
    
    def test_spending_by_person_no_participants(self):
        """Test per-person spending with empty participants"""
        expenses = []
        participants = []
        
        breakdown = AnalyticsService.calculate_spending_by_person(expenses, participants)
        
        assert breakdown == {}
    
    def test_average_spending_zero_duration(self):
        """Test average spending with zero duration"""
        expenses = [{"amount": 100}]
        
        avg = AnalyticsService.calculate_average_spending(expenses, trip_duration_days=0)
        
        assert avg["daily_average"] == Decimal("0")
    
    def test_top_categories_more_than_available(self):
        """Test requesting more top categories than exist"""
        expenses = [
            {"category": "Food", "amount": 100},
            {"category": "Transport", "amount": 50},
        ]
        
        top = AnalyticsService.get_top_categories(expenses, limit=10)
        
        assert len(top) == 2
