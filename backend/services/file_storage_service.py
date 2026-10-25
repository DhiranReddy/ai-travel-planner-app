"""Pluggable local and S3-compatible file storage."""

import asyncio
import io
import os
import uuid
from pathlib import Path
from typing import Optional, Tuple

from fastapi import UploadFile
from fastapi.responses import FileResponse, RedirectResponse, Response

from backend.utils.config import config
from backend.utils.logging_config import logger

ALLOWED_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".gif", ".webp",
    ".pdf", ".doc", ".docx", ".txt", ".xlsx", ".xls", ".zip", ".rar",
}
ALLOWED_MIME_TYPES = {
    "image/jpeg", "image/png", "image/gif", "image/webp",
    "application/pdf", "text/plain", "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/zip", "application/x-rar-compressed", "application/vnd.rar",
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

        unique_filename = f"{uuid.uuid4()}{extension}"
        object_key = f"{self._category(extension)}/{trip_id}/{unique_filename}"
        if self.backend == "s3":
            buffer.seek(0)
            await asyncio.to_thread(
                self._client().upload_fileobj,
                buffer,
                config.S3_BUCKET,
                object_key,
                ExtraArgs={"ContentType": detected_mime},
            )
        else:
            destination = self.upload_dir / object_key
            destination.parent.mkdir(parents=True, exist_ok=True)
            await asyncio.to_thread(destination.write_bytes, data)
        return object_key, unique_filename, size, detected_mime

    async def download_response(self, object_key: str, filename: str, mime_type: str) -> Response:
        safe_filename = "".join(
            character for character in Path(filename).name
            if character.isprintable() and character not in {'"', "\r", "\n"}
        ) or "download"
        if self.backend == "s3":
            url = await asyncio.to_thread(
                self._client().generate_presigned_url,
                "get_object",
                Params={
                    "Bucket": config.S3_BUCKET,
                    "Key": object_key,
                    "ResponseContentDisposition": f'attachment; filename="{safe_filename}"',
                    "ResponseContentType": mime_type,
                },
                ExpiresIn=config.S3_PRESIGNED_URL_EXPIRE_SECONDS,
            )
            return RedirectResponse(url=url, status_code=307)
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
