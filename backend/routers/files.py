"""
File router - handles file upload, download, and management
"""

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File as FastAPIFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from typing import List, Optional
from uuid import UUID

from database import get_db
from models.file import File
from models.trip import Trip
from models.user import User
from schemas.file import FileUploadResponse, FileListResponse, FileUpdateRequest
from services.file_storage_service import file_storage
from dependencies.auth import get_current_user

router = APIRouter()


@router.post("/upload/{trip_id}", response_model=FileUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_file(
    trip_id: UUID,
    file: UploadFile = FastAPIFile(...),
    description: Optional[str] = None,
    category: Optional[str] = None,
    is_public: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Upload a file to a trip.
    
    - **trip_id**: ID of the trip
    - **file**: File to upload (max 10MB)
    - **description**: Optional file description
    - **category**: Optional category (document, image, itinerary, booking, etc.)
    - **is_public**: Whether file is publicly accessible
    
    Allowed file types:
    - Images: jpg, jpeg, png, gif, webp
    - Documents: pdf, doc, docx, txt, xlsx, xls
    - Archives: zip, rar
    """
    try:
        # Verify trip exists
        trip = db.query(Trip).filter(Trip.id == trip_id).first()
        if not trip:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Trip not found"
            )
        
        # Verify ownership
        if trip.owner_id != str(current_user.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to upload files to this trip"
            )
        
        # Save file to disk
        try:
            file_path, unique_filename, file_size, mime_type = await file_storage.save_file(
                file=file,
                trip_id=str(trip_id)
            )
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(e)
            )
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Error uploading file: {str(e)}"
            )
        
        # Create database record
        db_file = File(
            trip_id=trip_id,
            uploaded_by=current_user.id,
            filename=unique_filename,
            original_filename=file.filename,
            file_path=file_path,
            file_size=file_size,
            mime_type=mime_type,
            description=description,
            category=category,
            is_public=is_public
        )
        
        db.add(db_file)
        db.commit()
        db.refresh(db_file)
        
        return db_file
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to upload file: {str(e)}"
        )


@router.get("/{file_id}/download")
async def download_file(
    file_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Download a file by ID.
    
    - **file_id**: ID of the file to download
    """
    # Get file record
    db_file = db.query(File).filter(File.id == file_id).first()
    if not db_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )
    
    # Check if file exists on disk
    file_path = file_storage.get_file_path(db_file.file_path)
    if not file_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found on disk"
        )
    
    # Return file
    return FileResponse(
        path=file_path,
        filename=db_file.original_filename,
        media_type=db_file.mime_type
    )


@router.get("/trip/{trip_id}", response_model=List[FileListResponse])
async def get_trip_files(
    trip_id: UUID,
    category: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get all files for a trip.
    
    - **trip_id**: ID of the trip
    - **category**: Optional filter by category
    """
    # Verify trip exists
    trip = db.query(Trip).filter(Trip.id == trip_id).first()
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )
    
    # Query files
    query = db.query(File).filter(File.trip_id == trip_id)
    
    if category:
        query = query.filter(File.category == category)
    
    files = query.all()
    return files


@router.get("/{file_id}", response_model=FileListResponse)
async def get_file_details(
    file_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get file details by ID.
    
    - **file_id**: ID of the file
    """
    db_file = db.query(File).filter(File.id == file_id).first()
    if not db_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )
    
    return db_file


@router.put("/{file_id}", response_model=FileListResponse)
async def update_file_metadata(
    file_id: UUID,
    file_update: FileUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Update file metadata (description, category, visibility).
    
    - **file_id**: ID of the file
    - **description**: New description
    - **category**: New category
    - **is_public**: New visibility setting
    """
    db_file = db.query(File).filter(File.id == file_id).first()
    if not db_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )
    
    # Update fields if provided
    if file_update.description is not None:
        db_file.description = file_update.description
    if file_update.category is not None:
        db_file.category = file_update.category
    if file_update.is_public is not None:
        db_file.is_public = file_update.is_public
    
    db.commit()
    db.refresh(db_file)
    
    return db_file


@router.delete("/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_file(
    file_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Delete a file.
    
    - **file_id**: ID of the file to delete
    """
    db_file = db.query(File).filter(File.id == file_id).first()
    if not db_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )
    
    # Delete file from disk
    file_storage.delete_file(db_file.file_path)
    
    # Delete database record
    db.delete(db_file)
    db.commit()
    
    return None


@router.get("/shared/{file_id}")
async def get_shared_file(
    file_id: UUID,
    db: Session = Depends(get_db)
):
    """
    Get a shared (public) file without authentication.
    
    - **file_id**: ID of the file
    """
    db_file = db.query(File).filter(File.id == file_id, File.is_public == True).first()
    if not db_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Public file not found"
        )
    
    # Check if file exists on disk
    file_path = file_storage.get_file_path(db_file.file_path)
    if not file_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found on disk"
        )
    
    # Return file
    return FileResponse(
        path=file_path,
        filename=db_file.original_filename,
        media_type=db_file.mime_type
    )
