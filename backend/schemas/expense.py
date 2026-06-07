"""
Expense schemas for request/response validation
"""

from pydantic import BaseModel, Field, field_validator
from typing import Optional, List, Union
from datetime import datetime
from backend.models.expense import ExpenseCategory


class ExpenseSplitCreate(BaseModel):
    """Schema for creating expense split"""
    participant_id: str
    amount: float = Field(gt=0, description="Amount for this participant")
    paid: bool = False


class ExpenseSplitResponse(BaseModel):
    """Schema for expense split response"""
    participant_id: str
    amount: float
    paid: bool


class CreateExpenseRequest(BaseModel):
    """Schema for creating a new expense"""
    trip_id: str
    title: str = Field(..., min_length=1, max_length=200)
    amount: float = Field(gt=0, description="Total amount")
    currency: str = Field(default="USD", min_length=3, max_length=3)
    category: ExpenseCategory
    date: Union[datetime, str]
    paid_by: str
    split_between: List[ExpenseSplitCreate] = []
    receipt_file_id: Optional[str] = None
    notes: Optional[str] = Field(None, max_length=1000)
    location: Optional[str] = Field(None, max_length=200)
    
    @field_validator('date', mode='before')
    @classmethod
    def parse_date(cls, v):
        """Parse date string to datetime"""
        if isinstance(v, str):
            # Try parsing as date-only format (YYYY-MM-DD)
            if len(v) == 10 and v.count('-') == 2:
                return datetime.strptime(v, '%Y-%m-%d')
            # Otherwise let pydantic handle it
            return v
        return v
    
    class Config:
        json_schema_extra = {
            "example": {
                "trip_id": "507f1f77bcf86cd799439011",
                "title": "Dinner at Local Restaurant",
                "amount": 120.50,
                "currency": "USD",
                "category": "food",
                "date": "2026-03-10",
                "paid_by": "507f1f77bcf86cd799439012",
                "split_between": [
                    {"participant_id": "user123", "amount": 60.25, "paid": False},
                    {"participant_id": "user456", "amount": 60.25, "paid": False}
                ],
                "notes": "Great seafood place near the beach"
            }
        }


class UpdateExpenseRequest(BaseModel):
    """Schema for updating an expense"""
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    amount: Optional[float] = Field(None, gt=0)
    currency: Optional[str] = Field(None, min_length=3, max_length=3)
    category: Optional[ExpenseCategory] = None
    date: Optional[Union[datetime, str]] = None
    paid_by: Optional[str] = None
    split_between: Optional[List[ExpenseSplitCreate]] = None
    receipt_file_id: Optional[str] = None
    notes: Optional[str] = Field(None, max_length=1000)
    location: Optional[str] = Field(None, max_length=200)
    
    @field_validator('date', mode='before')
    @classmethod
    def parse_date(cls, v):
        """Parse date string to datetime"""
        if v is None:
            return v
        if isinstance(v, str):
            # Try parsing as date-only format (YYYY-MM-DD)
            if len(v) == 10 and v.count('-') == 2:
                return datetime.strptime(v, '%Y-%m-%d')
            # Otherwise let pydantic handle it
            return v
        return v


class ExpenseResponse(BaseModel):
    """Schema for expense response"""
    id: str
    trip_id: str
    title: str
    amount: float
    currency: str
    category: str
    date: str
    paid_by: str
    split_between: List[ExpenseSplitResponse]
    receipt_file_id: Optional[str]
    notes: Optional[str]
    location: Optional[str]
    created_by: str
    created_at: str
    updated_at: str


class MarkSplitPaidRequest(BaseModel):
    """Schema for marking a split as paid"""
    participant_id: str
    paid: bool


class ExpenseSummary(BaseModel):
    """Schema for expense summary by category"""
    category: str
    total: float
    count: int
    currency: str


class TripExpenseSummaryResponse(BaseModel):
    """Schema for trip expense summary"""
    total_expenses: float
    currency: str
    by_category: List[ExpenseSummary]
    total_count: int
    outstanding_amount: float  # Amount not yet settled
    trip_budget: Optional[float] = None
    budget_remaining: Optional[float] = None
    budget_utilization_percent: Optional[float] = None
    over_budget: bool = False
