"""
Packing list model for MongoDB using Beanie
"""

from beanie import Document
from pydantic import Field
from datetime import datetime
from typing import List, Optional


class PackingItem(Document):
    """Individual packing list item"""
    
    trip_id: str  # Reference to Trip ID
    category: str  # e.g., 'clothing', 'toiletries', 'electronics', 'documents', 'medications', 'accessories'
    item_name: str
    quantity: int = 1
    is_packed: bool = False
    notes: Optional[str] = None
    added_by: str  # User ID who added the item
    is_ai_suggested: bool = False  # Whether this was AI-generated
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    def to_dict(self):
        """Convert model to dictionary for API responses"""
        return {
            "id": str(self.id),
            "trip_id": self.trip_id,
            "category": self.category,
            "item_name": self.item_name,
            "quantity": self.quantity,
            "is_packed": self.is_packed,
            "notes": self.notes,
            "added_by": self.added_by,
            "is_ai_suggested": self.is_ai_suggested,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None
        }
    
    class Settings:
        name = "packing_items"
