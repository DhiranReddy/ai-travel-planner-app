"""
Packing List Schemas
"""
from pydantic import BaseModel, Field
from typing import Optional, Dict
from datetime import datetime


class PackingItemCreate(BaseModel):
    """Schema for creating a new packing item"""
    trip_id: str = Field(..., description="Trip ID this item belongs to")
    category: str = Field(..., description="Item category (clothing, toiletries, electronics, documents, accessories, medications)")
    item_name: str = Field(..., description="Name of the item")
    quantity: int = Field(default=1, ge=1, description="Quantity of items")
    notes: Optional[str] = Field(None, description="Additional notes or details")
    is_ai_suggested: bool = Field(default=False, description="Whether this item was AI-generated")


class PackingItemUpdate(BaseModel):
    """Schema for updating a packing item"""
    category: Optional[str] = Field(None, description="Item category")
    item_name: Optional[str] = Field(None, description="Name of the item")
    quantity: Optional[int] = Field(None, ge=1, description="Quantity of items")
    is_packed: Optional[bool] = Field(None, description="Whether item is packed")
    notes: Optional[str] = Field(None, description="Additional notes or details")


class PackingItemResponse(BaseModel):
    """Schema for packing item response"""
    id: str
    trip_id: str
    category: str
    item_name: str
    quantity: int
    is_packed: bool
    notes: Optional[str]
    added_by: Optional[str]
    is_ai_suggested: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class GeneratePackingListRequest(BaseModel):
    """Schema for generating AI packing list"""
    trip_id: str = Field(..., description="Trip ID to generate packing list for")
    include_categories: Optional[list[str]] = Field(None, description="Specific categories to include (optional)")


class PackingListSummary(BaseModel):
    """Schema for packing list summary/progress"""
    total_items: int
    packed_items: int
    completion_percent: float
    by_category: Dict[str, Dict[str, int]]  # {category: {total: X, packed: Y}}
