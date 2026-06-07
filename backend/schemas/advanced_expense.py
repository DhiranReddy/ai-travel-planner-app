"""
Pydantic schemas for advanced expense splitting
"""

from datetime import datetime
from typing import List, Optional, Dict
from decimal import Decimal
from pydantic import BaseModel, Field


class ExpenseItemSplitSchema(BaseModel):
    """Schema for individual item split"""
    item_id: str
    participant_id: str
    quantity: float = Field(gt=0)
    amount_per_unit: Decimal


class ExpenseItemSchema(BaseModel):
    """Schema for individual line item"""
    item_id: str
    name: str
    category: str
    description: Optional[str] = None
    total_amount: Decimal = Field(gt=0)
    quantity: float = 1.0
    unit_price: Optional[Decimal] = None
    splits: List[ExpenseItemSplitSchema] = []
    notes: Optional[str] = None


class ParticipantExpenseSchema(BaseModel):
    """Schema for participant expense tracking"""
    participant_id: str
    paid_amount: Decimal = Decimal("0")
    owes_amount: Decimal = Decimal("0")
    items_bought: int = 0


class SettlementTransferSchema(BaseModel):
    """Schema for settlement transfer"""
    from_participant_id: str
    to_participant_id: str
    amount: Decimal = Field(gt=0)
    currency: str = "USD"
    reason: Optional[str] = None
    settled: bool = False


class CreateAdvancedExpenseSchema(BaseModel):
    """Schema for creating advanced expense"""
    trip_id: str
    title: str
    category: str
    description: Optional[str] = None
    date: Optional[datetime] = None
    
    items: List[ExpenseItemSchema]
    total_amount: Decimal = Field(gt=0)
    currency: str = "USD"
    
    payment_method: str  # cash, card, bank_transfer, digital_wallet, split
    paid_by: str
    
    split_type: str = "itemized"  # equal, itemized, percentage, custom
    
    receipt_url: Optional[str] = None
    tags: Optional[List[str]] = []


class UpdateAdvancedExpenseSchema(BaseModel):
    """Schema for updating advanced expense"""
    title: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    date: Optional[datetime] = None
    
    items: Optional[List[ExpenseItemSchema]] = None
    total_amount: Optional[Decimal] = None
    
    payment_method: Optional[str] = None
    paid_by: Optional[str] = None
    
    split_type: Optional[str] = None
    
    receipt_url: Optional[str] = None
    tags: Optional[List[str]] = None


class AdvancedExpenseSchema(BaseModel):
    """Schema for complete advanced expense"""
    id: str
    trip_id: str
    created_by: str
    
    title: str
    category: str
    description: Optional[str] = None
    date: datetime
    
    items: List[ExpenseItemSchema]
    total_amount: Decimal
    currency: str
    
    payment_method: str
    paid_by: str
    
    split_type: str
    participants: Dict[str, ParticipantExpenseSchema]
    
    receipt_url: Optional[str] = None
    tags: List[str]
    
    created_at: datetime
    updated_at: datetime
    
    class Config:
        from_attributes = True


class SettlementCalculationSchema(BaseModel):
    """Schema for settlement calculation response"""
    settlements: List[SettlementTransferSchema]
    total_transfers: int
    currency: str
    final_balances: Dict[str, Decimal]  # participant_id -> final balance


class ExpenseSummarySchema(BaseModel):
    """Schema for expense summary"""
    total_expenses: Decimal
    total_by_category: Dict[str, Decimal]
    per_person_total: Decimal
    settlements_needed: int
    fully_settled: bool
    currency: str


class BulkExpenseCreationSchema(BaseModel):
    """Schema for creating multiple expenses at once"""
    trip_id: str
    expenses: List[CreateAdvancedExpenseSchema]


class ItemizedExpenseReportSchema(BaseModel):
    """Schema for detailed expense report"""
    trip_id: str
    trip_name: str
    date_range: str
    
    total_expenses: Decimal
    by_category: Dict[str, Decimal]
    by_participant: Dict[str, Dict]  # participant_id -> {paid, owes, balance}
    
    settlements: List[SettlementTransferSchema]
    currency: str
