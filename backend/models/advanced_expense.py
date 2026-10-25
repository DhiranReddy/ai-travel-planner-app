"""
Advanced expense splitting model and logic
Supports itemized bills with per-person item tracking and auto-settlement calculation.
"""

from datetime import datetime
from typing import List, Optional, Dict
from pydantic import BaseModel, Field
from enum import Enum
from decimal import Decimal
from beanie import Document


class PaymentMethod(str, Enum):
    """Payment method for expense"""
    CASH = "cash"
    CARD = "card"
    BANK_TRANSFER = "bank_transfer"
    DIGITAL_WALLET = "digital_wallet"
    SPLIT = "split"


class CurrencyCode(str, Enum):
    """ISO 4217 currency codes"""
    USD = "USD"
    EUR = "EUR"
    GBP = "GBP"
    JPY = "JPY"
    AUD = "AUD"
    CAD = "CAD"
    SGD = "SGD"
    HKD = "HKD"
    INR = "INR"
    MXN = "MXN"
    BRL = "BRL"


class ExpenseItemSplit(BaseModel):
    """Individual item split among participants"""
    item_id: str
    participant_id: str
    quantity: float = Field(gt=0)
    amount_per_unit: Decimal


class ExpenseItem(BaseModel):
    """Individual line item in an expense"""
    item_id: str
    name: str
    category: str  # Food, Transport, Accommodation, Activity, Other
    description: Optional[str] = None
    total_amount: Decimal
    quantity: float = 1.0
    unit_price: Optional[Decimal] = None
    splits: List[ExpenseItemSplit] = []  # Empty = split equally
    notes: Optional[str] = None


class ParticipantExpense(BaseModel):
    """Track what each participant paid and what they owe"""
    participant_id: str
    paid_amount: Decimal = Decimal("0")  # What they paid
    owes_amount: Decimal = Decimal("0")  # What others paid on their behalf
    items_bought: int = 0  # Count of items they bought


class SettlementTransfer(BaseModel):
    """Payment transfer between participants"""
    from_participant_id: str
    to_participant_id_id: str
    amount: Decimal
    currency: str = "USD"
    reason: str = ""  # e.g., "Settle expenses from Day 1"
    settled: bool = False


class AdvancedExpense(Document):
    """Advanced expense with itemized splits"""
    trip_id: str
    created_by: str
    
    title: str
    category: str  # Food, Transport, Accommodation, Activity, Other
    description: Optional[str] = None
    date: datetime = Field(default_factory=datetime.now)
    
    # Item-level breakdown
    items: List[ExpenseItem] = []
    total_amount: Decimal
    currency: CurrencyCode = CurrencyCode.USD
    
    # Payment tracking
    payment_method: PaymentMethod
    paid_by: str  # Who actually paid
    
    # Split details
    split_type: str  # "equal", "itemized", "percentage", "custom"
    participants: Dict[str, ParticipantExpense] = {}
    
    # Metadata
    receipt_url: Optional[str] = None
    tags: List[str] = []
    settled: bool = False
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: datetime = Field(default_factory=datetime.now)
    
    class Config:
        use_enum_values = True

    class Settings:
        name = "advanced_expenses"

    def to_dict(self) -> dict:
        data = self.model_dump(exclude={"id"}, mode="json")
        data["id"] = str(self.id)
        return data


class ExpenseSplitCalculator:
    """Helper class for calculating expense splits"""
    
    @staticmethod
    def calculate_equal_split(
        total_amount: Decimal,
        participant_ids: List[str]
    ) -> Dict[str, Decimal]:
        """
        Calculate equal split among participants
        
        Args:
            total_amount: Total expense amount
            participant_ids: List of participant IDs
            
        Returns:
            Dict mapping participant_id to their share
        """
        if not participant_ids:
            return {}
        
        per_person = total_amount / len(participant_ids)
        return {pid: per_person for pid in participant_ids}
    
    @staticmethod
    def calculate_itemized_split(
        items: List[ExpenseItem],
        participant_ids: List[str]
    ) -> Dict[str, Decimal]:
        """
        Calculate split based on itemized splits
        
        Args:
            items: List of expense items with splits
            participant_ids: List of all participant IDs
            
        Returns:
            Dict mapping participant_id to their total share
        """
        splits = {pid: Decimal("0") for pid in participant_ids}
        
        for item in items:
            if not item.splits:
                # No explicit splits - equal among all
                per_person = item.total_amount / len(participant_ids)
                for pid in participant_ids:
                    splits[pid] += per_person
            else:
                # Use explicit splits
                for split in item.splits:
                    if split.participant_id in splits:
                        splits[split.participant_id] += (
                            split.amount_per_unit * Decimal(str(split.quantity))
                        )
        
        return splits
    
    @staticmethod
    def calculate_settlements(
        paid_by: str,
        payment_shares: Dict[str, Decimal],
        paid_amounts: Optional[Dict[str, Decimal]] = None
    ) -> List[Dict]:
        """
        Calculate settlement transfers between participants
        
        Args:
            paid_by: ID of person who paid
            payment_shares: Dict of participant_id -> share amount
            paid_amounts: Optional dict of who paid what (for partial payments)
            
        Returns:
            List of settlement transfers
        """
        settlements = []
        
        # Calculate net balances
        balances = {}
        
        for participant_id, share in payment_shares.items():
            if participant_id == paid_by:
                # They paid total, minus what they owe
                balances[participant_id] = sum(payment_shares.values()) - share
            else:
                # They owe this amount
                balances[participant_id] = -share
        
        # Create transfers (minimize number of transactions)
        # For simplicity: creditors transfer to debtors
        creditors = [(pid, bal) for pid, bal in balances.items() if bal > 0]
        debtors = [(pid, bal) for pid, bal in balances.items() if bal < 0]
        
        for creditor_id, owed_amount in creditors:
            remaining = owed_amount
            
            for debtor_id, owes_amount in debtors:
                if remaining <= 0:
                    break
                
                transfer_amount = min(remaining, abs(owes_amount))
                
                if transfer_amount > 0:
                    settlements.append({
                        "from": debtor_id,
                        "to": creditor_id,
                        "amount": transfer_amount,
                    })
                    
                    remaining -= transfer_amount
        
        return settlements

    @staticmethod
    def settle_balances(balances: Dict[str, Decimal]) -> List[Dict]:
        """Minimize transfers for aggregate participant balances."""
        creditors = [[pid, amount] for pid, amount in balances.items() if amount > 0]
        debtors = [[pid, -amount] for pid, amount in balances.items() if amount < 0]
        settlements = []
        creditor_index = debtor_index = 0

        while creditor_index < len(creditors) and debtor_index < len(debtors):
            creditor_id, credit = creditors[creditor_index]
            debtor_id, debt = debtors[debtor_index]
            amount = min(credit, debt)
            if amount > 0:
                settlements.append({"from": debtor_id, "to": creditor_id, "amount": amount})
            creditors[creditor_index][1] -= amount
            debtors[debtor_index][1] -= amount
            if creditors[creditor_index][1] <= Decimal("0.01"):
                creditor_index += 1
            if debtors[debtor_index][1] <= Decimal("0.01"):
                debtor_index += 1

        return settlements
    
    @staticmethod
    def validate_splits(
        items: List[ExpenseItem],
        total_amount: Decimal,
        tolerance: Decimal = Decimal("0.01")
    ) -> tuple[bool, Optional[str]]:
        """
        Validate that itemized splits add up correctly
        
        Args:
            items: List of expense items
            total_amount: Expected total
            tolerance: Allowed rounding difference
            
        Returns:
            Tuple of (is_valid, error_message)
        """
        calculated_total = sum(item.total_amount for item in items)
        
        difference = abs(calculated_total - total_amount)
        
        if difference > tolerance:
            return (
                False,
                f"Item total ({calculated_total}) doesn't match expense total ({total_amount}). Difference: {difference}"
            )
        
        return True, None
