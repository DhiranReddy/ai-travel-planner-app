"""
Settlement transfer log model for expense settlement workflows.
"""

from beanie import Document
from pydantic import BaseModel, Field
from datetime import datetime
from typing import List, Optional


class SettlementSplitRef(BaseModel):
    """A specific split entry toggled as part of a settlement transfer."""
    expense_id: str
    participant_id: str
    amount: float


class SettlementTransfer(Document):
    """Settlement transfer audit record."""

    trip_id: str
    from_participant: str
    to_participant: str
    amount_requested: float
    amount_marked: float
    currency: str = "USD"
    split_refs: List[SettlementSplitRef] = []
    created_by: str
    created_at: datetime = Field(default_factory=datetime.utcnow)
    undone_by: Optional[str] = None
    undone_at: Optional[datetime] = None

    class Settings:
        name = "settlement_transfers"

    def to_dict(self):
        return {
            "id": str(self.id),
            "trip_id": self.trip_id,
            "from_participant": self.from_participant,
            "to_participant": self.to_participant,
            "amount_requested": self.amount_requested,
            "amount_marked": self.amount_marked,
            "currency": self.currency,
            "split_refs": [
                {
                    "expense_id": split.expense_id,
                    "participant_id": split.participant_id,
                    "amount": split.amount,
                }
                for split in self.split_refs
            ],
            "created_by": self.created_by,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "undone_by": self.undone_by,
            "undone_at": self.undone_at.isoformat() if self.undone_at else None,
        }
