"""Pluggable local and S3-compatible file storage."""

import asyncio
import io
import os
import uuid
from pathlib import Path
from typing import Optional, Tuple
from urllib.parse import quote

from fastapi import UploadFile
from fastapi.responses import FileResponse, Response

from backend.utils.config import config
from backend.utils.logging_config import logger

ALLOWED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".gif", ".webp", ".heic", ".heif",
    ".pdf", ".doc", ".docx", ".txt", ".xlsx", ".xls", ".zip", ".rar",
}
ALLOWED_MIME_TYPES = {
    "image/jpeg", "image/png", "image/gif", "image/webp",
    "image/heic", "image/heif",
    "application/pdf", "text/plain", "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/zip", "application/x-rar-compressed", "application/vnd.rar", "application/x-rar",
}


class FileStorageService:
    def __init__(self) -> None:
        self.backend = config.STORAGE_BACKEND.lower()
        self.upload_dir = Path(config.UPLOAD_DIR)
        self.max_file_size = config.MAX_FILE_SIZE
        self._s3_client = None
        if self.backend == "local":
            self.upload_dir.mkdir(parents=True, exist_ok=True)

    def _client(self):
        if self._s3_client is None:
            try:
                import boto3
            except ImportError as exc:
                raise RuntimeError("boto3 is required when STORAGE_BACKEND=s3") from exc
            self._s3_client = boto3.client(
                "s3",
                endpoint_url=config.S3_ENDPOINT_URL,
                region_name=config.S3_REGION,
                aws_access_key_id=config.S3_ACCESS_KEY_ID,
                aws_secret_access_key=config.S3_SECRET_ACCESS_KEY,
            )
        return self._s3_client

    @staticmethod
    def _category(extension: str) -> str:
        if extension in {".jpg", ".jpeg", ".png", ".gif", ".webp"}:
            return "images"
        if extension in {".pdf", ".doc", ".docx", ".txt", ".xlsx", ".xls"}:
            return "documents"
        return "archives"

    @staticmethod
    def _detected_mime(data: bytes, declared: Optional[str]) -> str:
        try:
            import magic
            return magic.from_buffer(data[:8192], mime=True)
        except Exception:
            pass
        # libmagic missing (e.g. a dev machine): never trust the client's type for images.
        if (declared or "").startswith("image/"):
            try:
                from PIL import Image
                with Image.open(io.BytesIO(data)) as image:
                    return Image.MIME.get(image.format or "", "application/octet-stream")
            except Exception:
                return "application/octet-stream"
        return declared or "application/octet-stream"

    @staticmethod
    def _mime_allowed(extension: str, detected: str) -> bool:
        if detected in ALLOWED_MIME_TYPES:
            return True
        # Office Open XML files are ZIP containers when inspected by signature.
        return detected == "application/zip" and extension in {".docx", ".xlsx", ".zip"}

    async def save_file(self, file: UploadFile, trip_id: str) -> Tuple[str, str, int, str]:
        if not file.filename:
            raise ValueError("No filename provided")
        extension = Path(file.filename).suffix.lower()
        if extension not in ALLOWED_EXTENSIONS:
            raise ValueError("File type is not allowed")

        buffer = io.BytesIO()
        size = 0
        while chunk := await file.read(64 * 1024):
            size += len(chunk)
            if size > self.max_file_size:
                raise ValueError(f"File size exceeds {self.max_file_size // (1024 * 1024)}MB")
            buffer.write(chunk)
        data = buffer.getvalue()
        detected_mime = self._detected_mime(data, file.content_type)
        if not self._mime_allowed(extension, detected_mime):
            raise ValueError(f"File content does not match an allowed type ({detected_mime})")

        if detected_mime.startswith("image/"):
            # Trip photos are visible to everyone on the trip: drop GPS and camera EXIF.
            from backend.services.image_privacy import HEIC_MIME_TYPES, is_jpeg, strip_image_metadata
            data = strip_image_metadata(data)
            size = len(data)
            if detected_mime in HEIC_MIME_TYPES or extension in {".heic", ".heif"}:
                # Stored as JPEG so every browser can show it.
                if not is_jpeg(data):
                    raise ValueError("Could not convert this HEIC photo. Try exporting it as JPEG.")
                extension, detected_mime = ".jpg", "image/jpeg"
        unique_filename = f"{uuid.uuid4()}{extension}"
        object_key = f"{self._category(extension)}/{trip_id}/{unique_filename}"
        await self.save_bytes(data, object_key, detected_mime)
        return object_key, unique_filename, size, detected_mime

    async def save_bytes(self, data: bytes, object_key: str, mime_type: str) -> None:
        """Store already-validated bytes under object_key."""
        if self.backend == "s3":
            await asyncio.to_thread(
                self._client().put_object,
                Bucket=config.S3_BUCKET,
                Key=object_key,
                Body=data,
                ContentType=mime_type,
            )
            return
        destination = self.upload_dir / object_key
        destination.parent.mkdir(parents=True, exist_ok=True)
        await asyncio.to_thread(destination.write_bytes, data)

    async def download_response(self, object_key: str, filename: str, mime_type: str) -> Response:
        safe_filename = "".join(
            character for character in Path(filename).name
            if character.isprintable() and character not in {'"', "\r", "\n"}
        ) or "download"
        disposition = {"Content-Disposition": f"attachment; filename*=utf-8''{quote(safe_filename)}"}
        if self.backend == "s3":
            # Stream through the API: callers fetch with credentials, which a
            # cross-origin redirect to a presigned URL would break without bucket CORS.
            # ponytail: buffers whole object (<= MAX_FILE_SIZE); stream chunks if limits grow.
            try:
                obj = await asyncio.to_thread(
                    self._client().get_object, Bucket=config.S3_BUCKET, Key=object_key
                )
            except Exception as exc:
                raise FileNotFoundError(object_key) from exc
            body = await asyncio.to_thread(obj["Body"].read)
            return Response(content=body, media_type=mime_type, headers=disposition)
        path = self.upload_dir / object_key
        if not path.is_file():
            raise FileNotFoundError(object_key)
        return FileResponse(path=path, filename=safe_filename, media_type=mime_type)

    async def delete_file(self, object_key: str) -> bool:
        try:
            if self.backend == "s3":
                await asyncio.to_thread(
                    self._client().delete_object,
                    Bucket=config.S3_BUCKET,
                    Key=object_key,
                )
                return True
            path = self.upload_dir / object_key
            if not path.exists():
                return False
            await asyncio.to_thread(path.unlink)
            return True
        except Exception:
            logger.exception("Storage deletion failed for %s", object_key)
            return False

    async def healthcheck(self) -> bool:
        try:
            if self.backend == "s3":
                await asyncio.to_thread(self._client().head_bucket, Bucket=config.S3_BUCKET)
            else:
                self.upload_dir.mkdir(parents=True, exist_ok=True)
                if not os.access(self.upload_dir, os.W_OK):
                    return False
            return True
        except Exception:
            logger.exception("Storage health check failed")
            return False


file_storage = FileStorageService()
