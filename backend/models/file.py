"""
File model for document and image storage (MongoDB using Beanie)
"""

from beanie import Document
from pydantic import Field
from datetime import datetime
from typing import Optional
from bson import ObjectId


class File(Document):
    """File document model"""
    
    trip_id: str  # Reference to Trip ID
    uploaded_by: str  # Reference to User ID
    
    # File information
    filename: str
    original_filename: str
    file_path: str
    file_size: int  # in bytes
    mime_type: str
    
    # Metadata
    description: Optional[str] = None
    category: Optional[str] = None  # document, image, itinerary, booking, etc.
    is_public: bool = False
    
    # Timestamps
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    class Settings:
        name = "files"
        
    class Config:
        json_schema_extra = {
            "example": {
                "trip_id": "507f1f77bcf86cd799439011",
                "uploaded_by": "507f1f77bcf86cd799439022",
                "filename": "document_abc123.pdf",
                "original_filename": "flight_ticket.pdf",
                "file_size": 204800,
                "mime_type": "application/pdf"
            }
        }
    
    def __repr__(self):
        return f"<File {self.original_filename}>"
