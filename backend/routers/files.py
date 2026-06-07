"""
File router - handles file upload, download, and management (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File as FastAPIFile
from fastapi.responses import FileResponse
from typing import List, Optional
from bson import ObjectId
from bson.errors import InvalidId
from datetime import datetime
from pymongo import DESCENDING
import re

from backend.models.file import File
from backend.models.trip import Trip
from backend.models.user import User
from backend.schemas.file import FileUploadResponse, FileListResponse, FileUpdateRequest, FileCaptionUpdateRequest
from backend.services.file_storage_service import file_storage
from backend.dependencies.auth import get_current_user
from backend.utils.logging_config import logger

router = APIRouter()

MAX_PHOTOS_PER_TRIP = 5
MAX_PHOTOS_PER_USER = 50


@router.post("/upload/{trip_id}", response_model=FileUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_file(
    trip_id: str,
    file: UploadFile = FastAPIFile(...),
    description: Optional[str] = None,
    category: Optional[str] = None,
    is_public: bool = False,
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
    logger.info(f"[UPLOAD_FILE] Uploading file '{file.filename}' to trip {trip_id} by {current_user.email}")
    try:
        # Verify trip exists
        logger.debug(f"[UPLOAD_FILE] Verifying trip {trip_id}")
        try:
            trip = await Trip.get(ObjectId(trip_id))
        except InvalidId:
            logger.warning(f"[UPLOAD_FILE] X Invalid trip ID format: {trip_id}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid trip ID format"
            )
        
        if not trip:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Trip not found"
            )
        
        # Verify ownership
        if str(trip.owner_id) != str(current_user.id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to upload files to this trip"
            )
        
        # Enforce gallery limits for image uploads.
        if category == 'image' or (file.content_type and file.content_type.startswith('image/')):
            existing_photo_count = await File.find(
                {"trip_id": trip_id, "mime_type": {"$regex": "^image/", "$options": "i"}}
            ).count()

            existing_user_photo_count = await File.find(
                {"uploaded_by": str(current_user.id), "mime_type": {"$regex": "^image/", "$options": "i"}}
            ).count()
            
            if existing_photo_count >= MAX_PHOTOS_PER_TRIP:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Photo limit reached. Maximum {MAX_PHOTOS_PER_TRIP} photos per trip."
                )

            if existing_user_photo_count >= MAX_PHOTOS_PER_USER:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Photo limit reached. Maximum {MAX_PHOTOS_PER_USER} photos across all your trips."
                )
        
        # Save file to disk
        try:
            file_path, unique_filename, file_size, mime_type = await file_storage.save_file(
                file=file,
                trip_id=trip_id
            )
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(e)
            )
        except Exception as e:
            logger.error(f"[UPLOAD_FILE] X Error saving file '{file.filename}': {str(e)}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Error uploading file: {str(e)}"
            )
        
        # Create database record
        db_file = File(
            trip_id=trip_id,
            uploaded_by=str(current_user.id),
            filename=unique_filename,
            original_filename=file.filename,
            file_path=file_path,
            file_size=file_size,
            mime_type=mime_type,
            description=description,
            category=category,
            is_public=is_public
        )
        
        await db_file.insert()
        
        return db_file.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to upload file: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to upload file: {str(e)}"
        )


@router.get("/{file_id}/download")
async def download_file(
    file_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Download a file by ID.
    
    - **file_id**: ID of the file to download
    """
    # Get file record
    try:
        db_file = await File.get(ObjectId(file_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file ID format"
        )
    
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
    trip_id: str,
    category: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """
    Get all files for a trip.
    
    - **trip_id**: ID of the trip
    - **category**: Optional filter by category
    """
    # Verify trip exists
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )
    
    # Query files
    if category:
        files = await File.find(
            File.trip_id == trip_id,
            File.category == category
        ).to_list()
    else:
        files = await File.find(File.trip_id == trip_id).to_list()
    
    return [f.to_dict() for f in files]


@router.get("/{file_id}", response_model=FileListResponse)
async def get_file_details(
    file_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Get file details by ID.
    
    - **file_id**: ID of the file
    """
    try:
        db_file = await File.get(ObjectId(file_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file ID format"
        )
    
    if not db_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )
    
    return db_file.to_dict()


@router.put("/{file_id}", response_model=FileListResponse)
async def update_file_metadata(
    file_id: str,
    file_update: FileUpdateRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Update file metadata (description, category, visibility).
    
    - **file_id**: ID of the file
    - **description**: New description
    - **category**: New category
    - **is_public**: New visibility setting
    """
    try:
        db_file = await File.get(ObjectId(file_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file ID format"
        )
    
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
    
    await db_file.save()
    
    return db_file.to_dict()


@router.delete("/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_file(
    file_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Delete a file.
    
    - **file_id**: ID of the file to delete
    """
    try:
        db_file = await File.get(ObjectId(file_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file ID format"
        )
    
    if not db_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )
    
    # Delete file from disk
    file_storage.delete_file(db_file.file_path)
    
    # Delete database record
    await db_file.delete()
    
    return None


@router.get("/shared/{file_id}")
async def get_shared_file(file_id: str):
    """
    Get a shared (public) file without authentication.
    
    - **file_id**: ID of the file
    """
    try:
        db_file = await File.find_one(
            File.id == ObjectId(file_id),
            File.is_public == True
        )
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file ID format"
        )
    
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


@router.get("/trip/{trip_id}/photos", response_model=List[FileListResponse])
async def get_trip_photos(
    trip_id: str,
    current_user: User = Depends(get_current_user)
):
    """
    Get all photos for a trip (filtered by image mime types).
    """
    logger.info(f"[GET_PHOTOS] Fetching photos for trip {trip_id}")
    
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid trip ID format"
        )
    
    if not trip:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trip not found"
        )
    
    # Query only image files
    photos = await File.find(
        {"trip_id": trip_id, "mime_type": {"$regex": "^image/", "$options": "i"}}
    ).sort([("created_at", DESCENDING)]).to_list()
    
    logger.info(f"[GET_PHOTOS] Found {len(photos)} photos")
    return [p.to_dict() for p in photos]


@router.put("/{file_id}/caption", response_model=FileListResponse)
async def update_photo_caption(
    file_id: str,
    caption_data: FileCaptionUpdateRequest,
    current_user: User = Depends(get_current_user)
):
    """
    Update photo caption and location.
    """
    try:
        db_file = await File.get(ObjectId(file_id))
    except InvalidId:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file ID format"
        )
    
    if not db_file:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found"
        )
    
    # Update photo metadata
    db_file.caption = caption_data.caption
    if caption_data.location:
        db_file.location = caption_data.location
    
    db_file.updated_at = datetime.utcnow()
    await db_file.save()
    
    return db_file.to_dict()

