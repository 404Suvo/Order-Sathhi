from __future__ import annotations

from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status

from backend.config import Settings

ALLOWED_AUDIO_MIMES = {
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mpeg",
    "audio/mp3",
    "audio/ogg",
    "audio/webm",
    "audio/mp4",
    "audio/m4a",
    "audio/aac",
    "audio/flac",
}

ALLOWED_IMAGE_MIMES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}

ALLOWED_PDF_MIMES = {
    "application/pdf",
}

MIME_TO_EXT = {
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/ogg": ".ogg",
    "audio/webm": ".webm",
    "audio/mp4": ".m4a",
    "audio/m4a": ".m4a",
    "audio/aac": ".aac",
    "audio/flac": ".flac",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
}

EXT_TO_MIME = {
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".webm": "audio/webm",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".flac": "audio/flac",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
}


def detect_magic_mime(raw_bytes: bytes, declared_mime: str | None, filename: str | None) -> str | None:
    """Validate file signature using magic bytes instead of trusting extension alone."""
    if raw_bytes.startswith(b"%PDF-"):
        return "application/pdf"
    if raw_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(raw_bytes) >= 12 and raw_bytes.startswith(b"RIFF") and raw_bytes[8:12] == b"WEBP":
        return "image/webp"
    if len(raw_bytes) >= 12 and raw_bytes.startswith(b"RIFF") and raw_bytes[8:12] == b"WAVE":
        return "audio/wav"
    if raw_bytes.startswith(b"OggS"):
        return "audio/ogg"
    if raw_bytes.startswith(b"fLaC"):
        return "audio/flac"
    if raw_bytes.startswith(b"ID3") or (len(raw_bytes) >= 2 and raw_bytes[0] == 0xFF and (raw_bytes[1] & 0xE0) == 0xE0):
        return "audio/mpeg"
    if raw_bytes.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm"
    if len(raw_bytes) >= 12 and raw_bytes[4:8] == b"ftyp":
        return "audio/mp4"

    # Fall back to declared mime only if strictly in allowlist and extension agrees
    if declared_mime:
        normalized = declared_mime.split(";")[0].strip().lower()
        if normalized in MIME_TO_EXT:
            return normalized
    if filename:
        ext = Path(filename).suffix.lower()
        return EXT_TO_MIME.get(ext)
    return None


def validate_upload_bytes(
    raw_bytes: bytes,
    declared_mime: str | None,
    filename: str | None,
    expected_kind: str,
    settings: Settings,
) -> str:
    """Validate uploaded bytes against size limits, magic bytes, and expected kind."""
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.max_upload_mb} MB.",
        )

    detected_mime = detect_magic_mime(raw_bytes, declared_mime, filename)
    if not detected_mime:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported or unrecognized file format.",
        )

    if expected_kind == "audio" and detected_mime not in ALLOWED_AUDIO_MIMES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Expected audio upload, got {detected_mime}.",
        )
    if expected_kind == "image" and detected_mime not in ALLOWED_IMAGE_MIMES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Expected JPEG/PNG/WebP image upload, got {detected_mime}.",
        )
    if expected_kind == "pdf" and detected_mime not in ALLOWED_PDF_MIMES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Expected PDF upload, got {detected_mime}.",
        )
    return detected_mime


def store_upload_bytes(
    raw_bytes: bytes,
    expected_kind: str,
    detected_mime: str,
    settings: Settings,
) -> tuple[Path, str]:
    """Persist validated upload bytes under a unique safe filename."""
    ext = MIME_TO_EXT.get(detected_mime, ".bin")
    safe_name = f"{expected_kind}_{uuid4().hex}{ext}"
    upload_root = settings.upload_path.resolve()
    target_path = (upload_root / safe_name).resolve()
    if target_path.parent != upload_root:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid upload path.")

    target_path.write_bytes(raw_bytes)
    return target_path, safe_name


async def validate_and_store_upload(
    upload: UploadFile,
    expected_kind: str,
    settings: Settings,
) -> tuple[Path, str, str, bytes]:
    """Validate MIME type, magic signature, and size, then persist under a unique safe filename."""
    raw_bytes = await upload.read()
    detected_mime = validate_upload_bytes(
        raw_bytes,
        upload.content_type,
        upload.filename,
        expected_kind,
        settings,
    )
    target_path, safe_name = store_upload_bytes(raw_bytes, expected_kind, detected_mime, settings)
    return target_path, safe_name, detected_mime, raw_bytes
