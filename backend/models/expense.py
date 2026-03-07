"""
Expense model for MongoDB using Beanie
"""

from beanie import Document
from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional, List
from enum import Enum


class ExpenseCategory(str, Enum):
    """Expense categories"""
    ACCOMMODATION = "accommodation"
    TRANSPORTATION = "transportation"
    FOOD = "food"
    ACTIVITIES = "activities"
    SHOPPING = "shopping"
    ENTERTAINMENT = "entertainment"
    OTHER = "other"


class ExpenseSplit(BaseModel):
    """Individual expense split for a participant"""
    participant_id: str
    amount: float
    paid: bool = False


class Expense(Document):
    """Expense document model"""
    
    trip_id: str  # Reference to Trip ID
    title: str  # Expense description
    amount: float  # Total amount
    currency: str = "USD"  # Currency code
    category: ExpenseCategory
    date: datetime  #When the expense occurred
    paid_by: str  # User/Participant ID who paid
    split_between: List[ExpenseSplit] = []  # How expense is split
    receipt_file_id: Optional[str] = None  # Reference to uploaded receipt
    notes: Optional[str] = None
    location: Optional[str] = None  # Where expense occurred
    created_by: str  # User ID who created the expense
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    def to_dict(self):
        """Convert model to dictionary for API responses"""
        return {
            "id": str(self.id),
            "trip_id": self.trip_id,
            "title": self.title,
            "amount": self.amount,
            "currency": self.currency,
            "category": self.category,
            "date": self.date.isoformat() if self.date else None,
            "paid_by": self.paid_by,
            "split_between": [
                {
                    "participant_id": split.participant_id,
                    "amount": split.amount,
                    "paid": split.paid
                } for split in self.split_between
            ],
            "receipt_file_id": self.receipt_file_id,
            "notes": self.notes,
            "location": self.location,
            "created_by": self.created_by,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }
    
    class Settings:
        name = "expenses"
        
    class Config:
        json_schema_extra = {
            "example": {
                "trip_id": "507f1f77bcf86cd799439011",
                "title": "Hotel Accommodation",
                "amount": 450.00,
                "currency": "USD",
                "category": "accommodation",
                "date": "2026-03-10T00:00:00Z",
                "paid_by": "507f1f77bcf86cd799439012",
                "split_between": [
                    {"participant_id": "507f1f77bcf86cd799439013", "amount": 225.00, "paid": False},
                    {"participant_id": "507f1f77bcf86cd799439014", "amount": 225.00, "paid": False}
                ],
                "notes": "Hilton Downtown - 3 nights"
            }
        }
