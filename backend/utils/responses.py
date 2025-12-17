"""
Standardized API response models
"""

from typing import Any, Optional, Generic, TypeVar
from pydantic import BaseModel

T = TypeVar('T')


class SuccessResponse(BaseModel, Generic[T]):
    """Standard success response"""
    success: bool = True
    message: str
    data: Optional[T] = None
    
    class Config:
        json_schema_extra = {
            "example": {
                "success": True,
                "message": "Operation completed successfully",
                "data": {"id": "123", "name": "example"}
            }
        }


class ErrorResponse(BaseModel):
    """Standard error response"""
    success: bool = False
    error: str
    detail: Optional[str] = None
    
    class Config:
        json_schema_extra = {
            "example": {
                "success": False,
                "error": "Not Found",
                "detail": "The requested resource was not found"
            }
        }


class PaginatedResponse(BaseModel, Generic[T]):
    """Paginated response with metadata"""
    success: bool = True
    data: list[T]
    total: int
    page: int
    page_size: int
    total_pages: int
    
    class Config:
        json_schema_extra = {
            "example": {
                "success": True,
                "data": [],
                "total": 100,
                "page": 1,
                "page_size": 10,
                "total_pages": 10
            }
        }


def success_response(message: str, data: Any = None) -> dict:
    """
    Create a standardized success response.
    
    Args:
        message: Success message
        data: Optional response data
    
    Returns:
        Dictionary with standardized success format
    """
    return {
        "success": True,
        "message": message,
        "data": data
    }


def error_response(error: str, detail: Optional[str] = None) -> dict:
    """
    Create a standardized error response.
    
    Args:
        error: Error type or message
        detail: Optional detailed error message
    
    Returns:
        Dictionary with standardized error format
    """
    return {
        "success": False,
        "error": error,
        "detail": detail
    }


def paginated_response(
    data: list,
    total: int,
    page: int = 1,
    page_size: int = 10
) -> dict:
    """
    Create a paginated response with metadata.
    
    Args:
        data: List of items for current page
        total: Total number of items
        page: Current page number (1-indexed)
        page_size: Number of items per page
    
    Returns:
        Dictionary with paginated response format
    """
    total_pages = (total + page_size - 1) // page_size if total > 0 else 0
    
    return {
        "success": True,
        "data": data,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages
    }
