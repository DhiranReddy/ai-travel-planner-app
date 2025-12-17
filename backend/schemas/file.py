"""
File Pydantic schemas for validation
"""

from pydantic import BaseModel, Field
from typing import Optional
from uuid import UUID


class FileUploadResponse(BaseModel):
    """Schema for file upload response"""
    id: UUID
    trip_id: UUID
    filename: str
    original_filename: str
    file_size: int
    mime_type: str
    description: Optional[str] = None
    category: Optional[str] = None
    is_public: bool
    created_at: str
    
    class Config:
        from_attributes = True


class FileUpdateRequest(BaseModel):
    """Schema for updating file metadata"""
    description: Optional[str] = None
    category: Optional[str] = None
    is_public: Optional[bool] = None


class FileListResponse(BaseModel):
    """Schema for file list response"""
    id: UUID
    trip_id: UUID
    filename: str
    original_filename: str
    file_size: int
    mime_type: str
    description: Optional[str] = None
    category: Optional[str] = None
    is_public: bool
    uploaded_by: UUID
    created_at: str
    
    class Config:
        from_attributes = True
