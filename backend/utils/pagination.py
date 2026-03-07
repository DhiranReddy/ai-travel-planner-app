"""
Pagination utilities for API endpoints
"""

from typing import TypeVar, Generic, List
from pydantic import BaseModel
from fastapi import Query

T = TypeVar('T')


class PaginationParams:
    """Pagination query parameters"""
    
    def __init__(
        self,
        page: int = Query(1, ge=1, description="Page number (starts at 1)"),
        limit: int = Query(50, ge=1, le=100, description="Items per page (max 100)")
    ):
        self.page = page
        self.limit = limit
        self.skip = (page - 1) * limit


class PaginatedResponse(BaseModel, Generic[T]):
    """Generic paginated response model"""
    
    items: List[T]
    total: int
    page: int
    limit: int
    pages: int
    
    class Config:
        from_attributes = True


def paginate(items: List[T], total: int, page: int, limit: int) -> PaginatedResponse[T]:
    """
    Create a paginated response
    
    Args:
        items: List of items for current page
        total: Total number of items
        page: Current page number
        limit: Items per page
        
    Returns:
        PaginatedResponse with items and metadata
    """
    pages = (total + limit - 1) // limit  # Ceiling division
    
    return PaginatedResponse(
        items=items,
        total=total,
        page=page,
        limit=limit,
        pages=pages
    )
