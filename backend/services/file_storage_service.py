"""
File storage service for handling uploads
"""

import os
import uuid
import shutil
from pathlib import Path
from typing import BinaryIO, Tuple
from fastapi import UploadFile
from dotenv import load_dotenv
from backend.utils.logging_config import logger

load_dotenv()

UPLOAD_DIR = os.getenv("UPLOAD_DIR", "./uploads")
MAX_FILE_SIZE = int(os.getenv("MAX_FILE_SIZE", 10 * 1024 * 1024))  # 10MB default
ALLOWED_EXTENSIONS = {
    'image': {'.jpg', '.jpeg', '.png', '.gif', '.webp'},
    'document': {'.pdf', '.doc', '.docx', '.txt', '.xlsx', '.xls'},
    'other': {'.zip', '.rar'}
}


class FileStorageService:
    """Service for handling file storage operations"""
    
    def __init__(self):
        self.upload_dir = Path(UPLOAD_DIR)
        self.max_file_size = MAX_FILE_SIZE
        self._ensure_upload_dir()
    
    def _ensure_upload_dir(self):
        """Create upload directory if it doesn't exist"""
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        
        # Create subdirectories for organization
        (self.upload_dir / "images").mkdir(exist_ok=True)
        (self.upload_dir / "documents").mkdir(exist_ok=True)
        (self.upload_dir / "others").mkdir(exist_ok=True)
    
    def _get_file_category(self, filename: str) -> str:
        """Determine file category based on extension"""
        ext = Path(filename).suffix.lower()
        
        if ext in ALLOWED_EXTENSIONS['image']:
            return 'images'
        elif ext in ALLOWED_EXTENSIONS['document']:
            return 'documents'
        else:
            return 'others'
    
    def _is_allowed_file(self, filename: str) -> bool:
        """Check if file extension is allowed"""
        ext = Path(filename).suffix.lower()
        
        for category, extensions in ALLOWED_EXTENSIONS.items():
            if ext in extensions:
                return True
        return False
    
    def _generate_unique_filename(self, original_filename: str) -> Tuple[str, str]:
        """
        Generate a unique filename while preserving extension.
        
        Returns:
            Tuple of (unique_filename, file_extension)
        """
        ext = Path(original_filename).suffix.lower()
        unique_id = str(uuid.uuid4())
        unique_filename = f"{unique_id}{ext}"
        return unique_filename, ext
    
    async def save_file(
        self,
        file: UploadFile,
        trip_id: str
    ) -> Tuple[str, str, int, str]:
        """
        Save uploaded file to disk.
        
        Args:
            file: Uploaded file
            trip_id: ID of the trip this file belongs to
        
        Returns:
            Tuple of (file_path, unique_filename, file_size, mime_type)
        
        Raises:
            ValueError: If file is invalid or too large
        """
        # Validate file
        if not file.filename:
            raise ValueError("No filename provided")
        
        if not self._is_allowed_file(file.filename):
            raise ValueError(f"File type not allowed. Allowed types: {', '.join([ext for exts in ALLOWED_EXTENSIONS.values() for ext in exts])}")
        
        # Generate unique filename
        unique_filename, ext = self._generate_unique_filename(file.filename)
        category = self._get_file_category(file.filename)
        
        # Create trip-specific directory
        trip_dir = self.upload_dir / category / trip_id
        trip_dir.mkdir(parents=True, exist_ok=True)
        
        file_path = trip_dir / unique_filename
        
        # Save file with size check
        file_size = 0
        try:
            with open(file_path, "wb") as buffer:
                while chunk := await file.read(8192):  # Read in 8KB chunks
                    file_size += len(chunk)
                    
                    if file_size > self.max_file_size:
                        # Remove partially written file
                        os.remove(file_path)
                        raise ValueError(f"File size exceeds maximum allowed size of {self.max_file_size / (1024*1024)}MB")
                    
                    buffer.write(chunk)
        except Exception as e:
            # Clean up on error
            if file_path.exists():
                os.remove(file_path)
            raise e
        
        # Return relative path from upload directory
        relative_path = str(file_path.relative_to(self.upload_dir))
        
        return relative_path, unique_filename, file_size, file.content_type or "application/octet-stream"
    
    def delete_file(self, file_path: str) -> bool:
        """
        Delete a file from disk.
        
        Args:
            file_path: Relative path to file
        
        Returns:
            True if deleted successfully, False otherwise
        """
        try:
            full_path = self.upload_dir / file_path
            if full_path.exists():
                os.remove(full_path)
                return True
            return False
        except Exception as e:
            logger.error(f"Error deleting file: {str(e)}")
            return False
    
    def get_file_path(self, file_path: str) -> Path:
        """
        Get absolute path to a file.
        
        Args:
            file_path: Relative path to file
        
        Returns:
            Absolute Path object
        """
        return self.upload_dir / file_path
    
    def file_exists(self, file_path: str) -> bool:
        """
        Check if file exists.
        
        Args:
            file_path: Relative path to file
        
        Returns:
            True if file exists, False otherwise
        """
        return (self.upload_dir / file_path).exists()


# Create singleton instance
file_storage = FileStorageService()
