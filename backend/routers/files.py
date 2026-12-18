"""
File router - handles file upload, download, and management (MongoDB/Beanie)
"""

from fastapi import APIRouter, Depends, Form, HTTPException, status, UploadFile, File as FastAPIFile
from typing import List, Optional
from bson import ObjectId
from bson.errors import InvalidId
from datetime import datetime
from pymongo import DESCENDING

from backend.models.file import File
from backend.models.trip import Trip
from backend.models.user import User
from backend.models.participant import Participant, ParticipantStatus
from backend.schemas.file import FileUploadResponse, FileListResponse, FileUpdateRequest, FileCaptionUpdateRequest
from backend.services.file_storage_service import file_storage
from backend.services.photo_rules import date_taken_from_bytes, not_open_yet, taken_outside_trip
from backend.dependencies.auth import get_current_user
from backend.utils.logging_config import logger

router = APIRouter()

MAX_PHOTOS_PER_TRIP = 5
MAX_PHOTOS_PER_USER = 50


async def _get_trip_with_file_access(trip_id: str, current_user: User) -> Trip:
    try:
        trip = await Trip.get(ObjectId(trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid trip ID format") from exc
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.owner_id == str(current_user.id):
        return trip
    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "user_id": str(current_user.id),
            "status": ParticipantStatus.ACCEPTED.value,
        }
    )
    if not participant:
        raise HTTPException(status_code=403, detail="You do not have access to this trip")
    return trip


async def _get_authorized_file(file_id: str, current_user: User) -> File:
    try:
        db_file = await File.get(ObjectId(file_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid file ID format") from exc
    if not db_file:
        raise HTTPException(status_code=404, detail="File not found")
    await _get_trip_with_file_access(db_file.trip_id, current_user)
    return db_file


async def _require_file_manager(db_file: File, current_user: User) -> None:
    trip = await _get_trip_with_file_access(db_file.trip_id, current_user)
    if db_file.uploaded_by != str(current_user.id) and trip.owner_id != str(current_user.id):
        raise HTTPException(status_code=403, detail="Only the uploader or trip owner can modify this file")


@router.post("/upload/{trip_id}", response_model=FileUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_file(
    trip_id: str,
    file: UploadFile = FastAPIFile(...),
    # The app sends these in the form body; they used to be read from the URL and got lost.
    description: Optional[str] = Form(None),
    category: Optional[str] = Form(None),
    is_public: bool = Form(False),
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
        # Any accepted member can add files (receipts, photos); deleting stays with the uploader or owner.
        trip = await _get_trip_with_file_access(trip_id, current_user)

        # Trip photos (the Photos tab) must be from the trip: not before it is about to start,
        # and not a dated photo from some other time. Files-tab uploads (tickets, receipts) are exempt.
        if category == "photo":
            too_early = not_open_yet(trip.start_date, trip.end_date)
            if too_early:
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=too_early)
            head = await file.read(file_storage.max_file_size + 1)  # save_file enforces the limit
            await file.seek(0)
            wrong_trip = taken_outside_trip(date_taken_from_bytes(head), trip.start_date, trip.end_date)
            if wrong_trip:
                raise HTTPException(status_code=422, detail=wrong_trip)

        # Enforce gallery limits for image uploads.
        if category in ('image', 'photo') or (file.content_type and file.content_type.startswith('image/')):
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
                detail="Error uploading file"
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
        
        try:
            await db_file.insert()
        except Exception:
            # Avoid orphaning an object if metadata persistence fails.
            cleaned_up = await file_storage.delete_file(file_path)
            if not cleaned_up:
                logger.error("[UPLOAD_FILE] Failed to clean up orphaned object: %s", file_path)
            raise
        
        return db_file.to_dict()
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to upload file: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to upload file"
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
    db_file = await _get_authorized_file(file_id, current_user)
    
    try:
        return await file_storage.download_response(
            db_file.file_path, db_file.original_filename, db_file.mime_type
        )
    except FileNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored file not found"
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
    await _get_trip_with_file_access(trip_id, current_user)
    
    # Query files
    if category:
        files = await File.find(
            {"trip_id": trip_id, "category": category}
        ).to_list()
    else:
        files = await File.find({"trip_id": trip_id}).to_list()
    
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
    db_file = await _get_authorized_file(file_id, current_user)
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
    db_file = await _get_authorized_file(file_id, current_user)
    await _require_file_manager(db_file, current_user)
    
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
    db_file = await _get_authorized_file(file_id, current_user)
    await _require_file_manager(db_file, current_user)
    
    deleted = await file_storage.delete_file(db_file.file_path)
    if not deleted:
        raise HTTPException(status_code=503, detail="Storage deletion failed; file record was preserved")
    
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
        db_file = await File.find_one({"_id": ObjectId(file_id), "is_public": True})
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
    
    try:
        return await file_storage.download_response(
            db_file.file_path, db_file.original_filename, db_file.mime_type
        )
    except FileNotFoundError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored file not found"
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
    
    await _get_trip_with_file_access(trip_id, current_user)
    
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
    db_file = await _get_authorized_file(file_id, current_user)
    await _require_file_manager(db_file, current_user)
    
    # Update photo metadata
    db_file.caption = caption_data.caption
    if caption_data.location:
        db_file.location = caption_data.location
    
    db_file.updated_at = datetime.utcnow()
    await db_file.save()
    
    return db_file.to_dict()

