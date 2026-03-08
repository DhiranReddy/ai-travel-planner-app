"""
File Pydantic schemas for validation
"""

from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class FileUploadResponse(BaseModel):
    """Schema for file upload response"""
    id: str
    trip_id: str
    filename: str
    original_filename: str
    file_size: int
    mime_type: str
    description: Optional[str] = None
    category: Optional[str] = None
    is_public: bool
    caption: Optional[str] = None
    location: Optional[str] = None
    date_taken: Optional[str] = None
    created_at: str
    
    class Config:
        from_attributes = True


class FileUpdateRequest(BaseModel):
    """Schema for updating file metadata"""
    description: Optional[str] = None
    category: Optional[str] = None
    is_public: Optional[bool] = None


class FileCaptionUpdateRequest(BaseModel):
    """Schema for updating photo caption and location"""
    caption: str
    location: Optional[str] = None


class FileListResponse(BaseModel):
    """Schema for file list response"""
    id: str
    trip_id: str
    filename: str
    original_filename: str
    file_size: int
    mime_type: str
    description: Optional[str] = None
    category: Optional[str] = None
    is_public: bool
    uploaded_by: str
    caption: Optional[str] = None
    location: Optional[str] = None
    date_taken: Optional[str] = None
    created_at: str
    
    class Config:
        from_attributes = True
