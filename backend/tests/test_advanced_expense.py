"""
Tests for advanced expense splitting functionality
"""

import pytest
from decimal import Decimal
from datetime import datetime

from backend.models.advanced_expense import (
    ExpenseSplitCalculator,
    ExpenseItem,
    ExpenseItemSplit,
    CurrencyCode,
)


class TestExpenseSplitCalculator:
    """Tests for expense split calculation logic"""
    
    def test_calculate_equal_split(self):
        """Test equal split among participants"""
        total = Decimal("100.00")
        participants = ["user1", "user2", "user3", "user4"]
        
        splits = ExpenseSplitCalculator.calculate_equal_split(total, participants)
        
        assert len(splits) == 4
        assert all(amount == Decimal("25.00") for amount in splits.values())
        assert sum(splits.values()) == total
    
    def test_calculate_equal_split_two_people(self):
        """Test equal split between two people"""
        total = Decimal("50.00")
        participants = ["user1", "user2"]
        
        splits = ExpenseSplitCalculator.calculate_equal_split(total, participants)
        
        assert splits["user1"] == Decimal("25.00")
        assert splits["user2"] == Decimal("25.00")
    
    def test_calculate_equal_split_single_person(self):
        """Test equal split with one person (no split needed)"""
        total = Decimal("100.00")
        participants = ["user1"]
        
        splits = ExpenseSplitCalculator.calculate_equal_split(total, participants)
        
        assert splits["user1"] == Decimal("100.00")
    
    def test_calculate_equal_split_empty_participants(self):
        """Test equal split with no participants"""
        total = Decimal("100.00")
        participants = []
        
        splits = ExpenseSplitCalculator.calculate_equal_split(total, participants)
        
        assert splits == {}

    def test_settle_aggregate_balances(self):
        balances = {
            "payer": Decimal("75.00"),
            "traveler-a": Decimal("-25.00"),
            "traveler-b": Decimal("-50.00"),
        }

        settlements = ExpenseSplitCalculator.settle_balances(balances)

        assert settlements == [
            {"from": "traveler-a", "to": "payer", "amount": Decimal("25.00")},
            {"from": "traveler-b", "to": "payer", "amount": Decimal("50.00")},
        ]
    
    def test_calculate_itemized_split_no_explicit_splits(self):
        """Test itemized split with no explicit item splits (should equal split)"""
        items = [
            ExpenseItem(
                item_id="1",
                name="Food Item",
                category="Food",
                total_amount=Decimal("100.00"),
                splits=[]
            )
        ]
        participants = ["user1", "user2"]
        
        splits = ExpenseSplitCalculator.calculate_itemized_split(items, participants)
        
        assert splits["user1"] == Decimal("50.00")
        assert splits["user2"] == Decimal("50.00")
    
    def test_calculate_itemized_split_with_explicit_splits(self):
        """Test itemized split with explicit per-person splits"""
        items = [
            ExpenseItem(
                item_id="1",
                name="Pizza",
                category="Food",
                total_amount=Decimal("20.00"),
                splits=[
                    ExpenseItemSplit(
                        item_id="1",
                        participant_id="user1",
                        quantity=1,
                        amount_per_unit=Decimal("12.00")
                    ),
                    ExpenseItemSplit(
                        item_id="1",
                        participant_id="user2",
                        quantity=1,
                        amount_per_unit=Decimal("8.00")
                    )
                ]
            )
        ]
        participants = ["user1", "user2"]
        
        splits = ExpenseSplitCalculator.calculate_itemized_split(items, participants)
        
        assert splits["user1"] == Decimal("12.00")
        assert splits["user2"] == Decimal("8.00")
    
    def test_calculate_itemized_split_multiple_items(self):
        """Test itemized split with multiple items"""
        items = [
            ExpenseItem(
                item_id="1",
                name="Appetizers",
                category="Food",
                total_amount=Decimal("30.00"),
                splits=[
                    ExpenseItemSplit(
                        item_id="1",
                        participant_id="user1",
                        quantity=1,
                        amount_per_unit=Decimal("10.00")
                    ),
                    ExpenseItemSplit(
                        item_id="1",
                        participant_id="user2",
                        quantity=1,
                        amount_per_unit=Decimal("20.00")
                    )
                ]
            ),
            ExpenseItem(
                item_id="2",
                name="Main Courses",
                category="Food",
                total_amount=Decimal("50.00"),
                splits=[
                    ExpenseItemSplit(
                        item_id="2",
                        participant_id="user1",
                        quantity=2,
                        amount_per_unit=Decimal("15.00")  # $30
                    ),
                    ExpenseItemSplit(
                        item_id="2",
                        participant_id="user2",
                        quantity=1,
                        amount_per_unit=Decimal("20.00")
                    )
                ]
            )
        ]
        participants = ["user1", "user2"]
        
        splits = ExpenseSplitCalculator.calculate_itemized_split(items, participants)
        
        assert splits["user1"] == Decimal("40.00")  # 10 + 30
        assert splits["user2"] == Decimal("40.00")  # 20 + 20
    
    def test_calculate_settlements_simple_case(self):
        """Test settlement calculation in simple case"""
        paid_by = "user1"
        shares = {
            "user1": Decimal("0.00"),
            "user2": Decimal("50.00"),
            "user3": Decimal("50.00")
        }
        
        settlements = ExpenseSplitCalculator.calculate_settlements(paid_by, shares)
        
        # User2 and User3 owe User1
        assert len(settlements) == 2
        assert any(s["from"] == "user2" and s["to"] == "user1" for s in settlements)
        assert any(s["from"] == "user3" and s["to"] == "user1" for s in settlements)
    
    def test_calculate_settlements_unequal_shares(self):
        """Test settlement calculation with unequal shares"""
        paid_by = "user1"
        shares = {
            "user1": Decimal("0.00"),      # user1 owes nothing
            "user2": Decimal("30.00"),      # user2 owes 30
            "user3": Decimal("70.00")       # user3 owes 70
        }
        
        settlements = ExpenseSplitCalculator.calculate_settlements(paid_by, shares)
        
        # Verify total debts equal total owed
        total_owed = sum(s["amount"] for s in settlements)
        assert total_owed == Decimal("100.00")
    
    def test_validate_splits_valid(self):
        """Test split validation with valid splits"""
        items = [
            ExpenseItem(
                item_id="1",
                name="Item",
                category="Food",
                total_amount=Decimal("50.00")
            ),
            ExpenseItem(
                item_id="2",
                name="Item",
                category="Food",
                total_amount=Decimal("50.00")
            )
        ]
        
        is_valid, error = ExpenseSplitCalculator.validate_splits(
            items,
            Decimal("100.00")
        )
        
        assert is_valid is True
        assert error is None
    
    def test_validate_splits_invalid_total(self):
        """Test split validation with mismatched total"""
        items = [
            ExpenseItem(
                item_id="1",
                name="Item",
                category="Food",
                total_amount=Decimal("50.00")
            ),
            ExpenseItem(
                item_id="2",
                name="Item",
                category="Food",
                total_amount=Decimal("40.00")
            )
        ]
        
        is_valid, error = ExpenseSplitCalculator.validate_splits(
            items,
            Decimal("100.00")
        )
        
        assert is_valid is False
        assert error is not None
        assert "doesn't match" in error
    
    def test_validate_splits_within_tolerance(self):
        """Test split validation with rounding within tolerance"""
        items = [
            ExpenseItem(
                item_id="1",
                name="Item",
                category="Food",
                total_amount=Decimal("50.001")
            ),
            ExpenseItem(
                item_id="2",
                name="Item",
                category="Food",
                total_amount=Decimal("49.999")
            )
        ]
        
        is_valid, error = ExpenseSplitCalculator.validate_splits(
            items,
            Decimal("100.00"),
            tolerance=Decimal("0.01")
        )
        
        assert is_valid is True
        assert error is None


class TestAdvancedExpenseRouter:
    """Tests for advanced expense router endpoints"""
    
    @pytest.mark.asyncio
    async def test_create_itemized_expense_success(self):
        """Test successful itemized expense creation"""
        # Placeholder for integration test
        pass
    
    @pytest.mark.asyncio
    async def test_create_itemized_expense_invalid_total(self):
        """Test itemized expense creation with invalid item total"""
        # Placeholder for integration test
        pass
    
    @pytest.mark.asyncio
    async def test_calculate_settlements_success(self):
        """Test successful settlement calculation"""
        # Placeholder for integration test
        pass
    
    @pytest.mark.asyncio
    async def test_get_expense_summary(self):
        """Test expense summary retrieval"""
        # Placeholder for integration test
        pass


class TestExpenseCategories:
    """Tests for expense categories"""
    
    def test_valid_categories(self):
        """Test that all standard categories are supported"""
        categories = ["Food", "Transport", "Accommodation", "Activity", "Other"]
        
        for cat in categories:
            item = ExpenseItem(
                item_id="1",
                name="Test",
                category=cat,
                total_amount=Decimal("10.00")
            )
            assert item.category == cat
    
    def test_currency_codes(self):
        """Test supported currency codes"""
        currencies = [
            CurrencyCode.USD, CurrencyCode.EUR, CurrencyCode.GBP,
            CurrencyCode.JPY, CurrencyCode.AUD, CurrencyCode.CAD,
            CurrencyCode.SGD, CurrencyCode.HKD, CurrencyCode.INR
        ]
        
        assert len(currencies) == 9
        assert CurrencyCode.USD.value == "USD"
        assert CurrencyCode.EUR.value == "EUR"
