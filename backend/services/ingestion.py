from __future__ import annotations

import hashlib
import logging
import re
import threading
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from backend.config import Settings, get_settings
from backend.models.models import AuditLog, GuardLog, Message, Order, Retailer
from backend.services.agent import OrderSaathiAgent, record_audit_log
from backend.services.multimodal import (
    AudioTranscriptionProvider,
    GeminiAudioTranscriptionProvider,
    GeminiVisionOCRProvider,
    ImageOCRProvider,
    PDFExtractionService,
)
from backend.utils.file_security import store_upload_bytes, validate_upload_bytes

logger = logging.getLogger(__name__)

_INGEST_LOCK_GUARD = threading.Lock()
_INGEST_LOCKS: dict[str, threading.Lock] = {}


def _get_ingest_lock(key: str) -> threading.Lock:
    with _INGEST_LOCK_GUARD:
        lock = _INGEST_LOCKS.get(key)
        if lock is None:
            lock = threading.Lock()
            _INGEST_LOCKS[key] = lock
        return lock


@dataclass(slots=True)
class IngestionOutcome:
    message: Message
    provider_status: dict[str, Any]
    extracted_raw_text: str | None
    unavailable_reason: str | None = None


class UnifiedIngestionService:
    """Unified multimodal ingestion pipeline for text, audio, handwritten image, and PDF orders."""

    def __init__(
        self,
        *,
        settings: Settings | None = None,
        audio_provider: AudioTranscriptionProvider | None = None,
        image_provider: ImageOCRProvider | None = None,
        agent: OrderSaathiAgent | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.audio_provider = audio_provider or GeminiAudioTranscriptionProvider(self.settings)
        self.image_provider = image_provider or GeminiVisionOCRProvider(self.settings)
        self.pdf_service = PDFExtractionService(ocr_provider=self.image_provider)
        self.agent = agent or OrderSaathiAgent(self.settings)

    def _build_deduplicated_result(self, db: Session, existing: Message) -> dict[str, Any]:
        order = db.get(Order, existing.order_id) if existing.order_id else None
        reply_msg: Message | None = None
        guard_log: GuardLog | None = None
        if order is not None:
            reply_msg = (
                db.query(Message)
                .filter(Message.order_id == order.order_id, Message.direction == "outbound")
                .order_by(Message.timestamp.desc())
                .first()
            )
            guard_log = (
                db.query(GuardLog)
                .filter(GuardLog.order_id == order.order_id)
                .order_by(GuardLog.timestamp.desc())
                .first()
            )
        logs = (
            db.query(AuditLog)
            .filter(AuditLog.message_id == existing.id)
            .order_by(AuditLog.id.asc())
            .all()
        )
        return {
            "message": existing,
            "order": order,
            "reply_message": reply_msg,
            "guard_log": guard_log,
            "activity_logs": logs,
            "provider_status": {
                "deduplicated": True,
                "deduplicated_message_id": existing.id,
                "ingestion_status": "deduplicated",
                "extraction_failed": existing.processing_status in ("RETRYABLE_FAILURE", "FAILED"),
                "unavailable_reason": existing.error_message,
            },
        }

    def _find_duplicate_message(
        self,
        db: Session,
        *,
        retailer_id: str,
        idempotency_key: str | None,
        content_hash: str,
    ) -> Message | None:
        if idempotency_key:
            by_key = (
                db.query(Message)
                .filter(
                    Message.retailer_id == retailer_id,
                    Message.direction == "inbound",
                    Message.idempotency_key == idempotency_key,
                )
                .order_by(Message.timestamp.desc())
                .first()
            )
            if by_key is not None:
                return by_key

        window_s = max(1, int(self.settings.message_dedup_window_seconds))
        cutoff = datetime.now(UTC).replace(tzinfo=None) - timedelta(seconds=window_s)
        recent = (
            db.query(Message)
            .filter(
                Message.retailer_id == retailer_id,
                Message.direction == "inbound",
                Message.content_hash == content_hash,
                Message.timestamp >= cutoff,
            )
            .order_by(Message.timestamp.desc())
            .first()
        )
        if recent is not None and recent.order_id is not None:
            return recent
        if recent is not None and recent.processing_status in ("RETRYABLE_FAILURE",):
            return recent
        return None

    async def ingest_and_process(
        self,
        db: Session,
        *,
        retailer_id: str,
        input_type: str,
        text: str | None = None,
        language_hint: str | None = None,
        file: UploadFile | None = None,
        idempotency_key: str | None = None,
    ) -> dict[str, Any]:
        normalized_type = input_type.strip().lower()
        if normalized_type not in {"text", "audio", "image", "pdf"}:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported input_type '{input_type}'. Must be text, audio, image, or pdf.",
            )

        raw_bytes: bytes | None = None
        declared_mime: str | None = None
        filename: str | None = None
        if normalized_type != "text":
            if file is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"File upload is required for input_type='{normalized_type}'.",
                )
            raw_bytes = await file.read()
            declared_mime = file.content_type
            filename = file.filename

        return await run_in_threadpool(
            self._ingest_and_process_sync,
            db,
            retailer_id=retailer_id,
            normalized_type=normalized_type,
            text=text,
            language_hint=language_hint,
            raw_bytes=raw_bytes,
            declared_mime=declared_mime,
            filename=filename,
            idempotency_key=idempotency_key.strip() if idempotency_key and idempotency_key.strip() else None,
        )

    def _ingest_and_process_sync(
        self,
        db: Session,
        *,
        retailer_id: str,
        normalized_type: str,
        text: str | None,
        language_hint: str | None,
        raw_bytes: bytes | None,
        declared_mime: str | None,
        filename: str | None,
        idempotency_key: str | None,
        existing_retry_msg: Message | None = None,
    ) -> dict[str, Any]:
        retailer = db.get(Retailer, retailer_id)
        if retailer is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Retailer '{retailer_id}' not found.",
            )

        detected_mime: str | None = None
        if normalized_type == "text":
            if not text or not text.strip():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Message text is required for input_type='text'.",
                )
            norm_text_for_hash = re.sub(r"\s+", " ", text.strip())
            content_hash = hashlib.sha256(
                f"{retailer_id}|text|{norm_text_for_hash}".encode("utf-8")
            ).hexdigest()
        else:
            assert raw_bytes is not None
            if existing_retry_msg is not None and existing_retry_msg.media_mime_type:
                detected_mime = existing_retry_msg.media_mime_type
            else:
                detected_mime = validate_upload_bytes(
                    raw_bytes, declared_mime, filename, normalized_type, self.settings
                )
            file_digest = hashlib.sha256(raw_bytes).hexdigest()
            content_hash = hashlib.sha256(
                f"{retailer_id}|{normalized_type}|{file_digest}".encode("utf-8")
            ).hexdigest()

        lock_key = f"msg:{retailer_id}:{idempotency_key or content_hash}"
        with _get_ingest_lock(lock_key):
            target_msg = existing_retry_msg
            if target_msg is None:
                dup = self._find_duplicate_message(
                    db,
                    retailer_id=retailer_id,
                    idempotency_key=idempotency_key,
                    content_hash=content_hash,
                )
                if dup is not None:
                    # Already created an order or completed processing -> return deduplicated result
                    if dup.order_id is not None or dup.processing_status in ("PROCESSED", "NEEDS_CLARIFICATION"):
                        return self._build_deduplicated_result(db, dup)
                    # Preserved retryable/failed message with explicit idempotency key or retryable state -> retry in place
                    if idempotency_key or dup.processing_status == "RETRYABLE_FAILURE":
                        target_msg = dup

            if target_msg is not None and target_msg.order_id is not None:
                return self._build_deduplicated_result(db, target_msg)

            media_filename: str | None = target_msg.media_filename if target_msg else None
            media_mime: str | None = (target_msg.media_mime_type if target_msg else None) or detected_mime
            raw_text = ""
            original_content = ""
            ingestion_provider = "direct_text"

            if normalized_type == "text":
                assert text is not None
                raw_text = text.strip()
                original_content = raw_text
            else:
                assert raw_bytes is not None and media_mime is not None
                if not media_filename:
                    _, media_filename = store_upload_bytes(
                        raw_bytes, normalized_type, media_mime, self.settings
                    )
                original_content = f"/api/v1/uploads/{media_filename}"

                if normalized_type == "audio":
                    mm_res = self.audio_provider.transcribe(raw_bytes, media_mime)
                elif normalized_type == "image":
                    mm_res = self.image_provider.extract_text(raw_bytes, media_mime)
                else:
                    mm_res = self.pdf_service.extract_pdf(raw_bytes)

                ingestion_provider = mm_res.provider
                if not mm_res.ok:
                    fail_status = (
                        "PROVIDER_UNAVAILABLE"
                        if mm_res.status == "unavailable"
                        else ("RETRYABLE_FAILURE" if mm_res.status == "retryable_error" or mm_res.retryable else "FAILED")
                    )
                    if target_msg is None:
                        msg = Message(
                            id=f"MSG-{uuid4().hex[:10].upper()}",
                            retailer_id=retailer.id,
                            direction="inbound",
                            input_type=normalized_type,
                            original_content=original_content,
                            media_filename=media_filename,
                            media_mime_type=media_mime,
                            extracted_raw_text=None,
                            normalized_text=None,
                            detected_language=language_hint or retailer.preferred_language,
                            processing_status=fail_status,
                            idempotency_key=idempotency_key,
                            content_hash=content_hash,
                            retry_count=0,
                            error_message=mm_res.error,
                        )
                        db.add(msg)
                    else:
                        msg = target_msg
                        msg.retry_count = (msg.retry_count or 0) + 1
                        msg.processing_status = fail_status
                        msg.error_message = mm_res.error
                    db.flush()

                    audit = record_audit_log(
                        db,
                        step_name=(
                            "GEMINI_RATE_LIMITED"
                            if mm_res.error_code == "too_many_requests" or mm_res.quota_type
                            else "MULTIMODAL_INGESTION_UNAVAILABLE"
                        ),
                        actor=mm_res.provider,
                        provider_mode="unavailable" if mm_res.status == "unavailable" else "error",
                        status="error",
                        summary=mm_res.error or "Multimodal ingestion provider failed.",
                        message_id=msg.id,
                        retailer_id=retailer.id,
                        details={
                            "input_type": normalized_type,
                            "media_filename": media_filename,
                            "retryable": mm_res.retryable,
                            "retry_after_seconds": mm_res.retry_after_seconds,
                            "quota_type": mm_res.quota_type,
                            "retry_count": msg.retry_count,
                        },
                    )
                    db.commit()
                    db.refresh(msg)
                    db.refresh(audit)
                    return {
                        "message": msg,
                        "order": None,
                        "reply_message": None,
                        "guard_log": None,
                        "activity_logs": [audit],
                        "provider_status": {
                            "ingestion_status": mm_res.status,
                            "ingestion_provider": mm_res.provider,
                            "unavailable_reason": mm_res.error,
                            "retryable": mm_res.retryable,
                            "retry_after_seconds": mm_res.retry_after_seconds,
                            "quota_type": mm_res.quota_type,
                            "extraction_failed": True,
                        },
                    }

                raw_text = mm_res.text

            if target_msg is None:
                inbound_msg = Message(
                    id=f"MSG-{uuid4().hex[:10].upper()}",
                    retailer_id=retailer.id,
                    direction="inbound",
                    input_type=normalized_type,
                    original_content=original_content,
                    media_filename=media_filename,
                    media_mime_type=media_mime,
                    extracted_raw_text=raw_text if normalized_type != "text" else None,
                    processing_status="RECEIVED",
                    idempotency_key=idempotency_key,
                    content_hash=content_hash,
                    retry_count=0,
                )
                db.add(inbound_msg)
            else:
                inbound_msg = target_msg
                inbound_msg.retry_count = (inbound_msg.retry_count or 0) + 1
                inbound_msg.extracted_raw_text = raw_text if normalized_type != "text" else inbound_msg.extracted_raw_text
                inbound_msg.processing_status = "RECEIVED"
                inbound_msg.error_message = None
            db.flush()

            order, reply_msg, guard_log, logs, agent_provider_status = self.agent.process_message(
                db,
                retailer=retailer,
                message=inbound_msg,
                raw_text=raw_text,
                language_hint=language_hint,
            )
            agent_provider_status["ingestion_status"] = "ok"
            agent_provider_status["ingestion_provider"] = ingestion_provider

            return {
                "message": inbound_msg,
                "order": order,
                "reply_message": reply_msg,
                "guard_log": guard_log,
                "activity_logs": logs,
                "provider_status": agent_provider_status,
            }

    async def retry_failed_message(
        self,
        db: Session,
        *,
        message_id: str,
        language_hint: str | None = None,
    ) -> dict[str, Any]:
        return await run_in_threadpool(
            self._retry_failed_message_sync,
            db,
            message_id=message_id,
            language_hint=language_hint,
        )

    def _retry_failed_message_sync(
        self,
        db: Session,
        *,
        message_id: str,
        language_hint: str | None = None,
    ) -> dict[str, Any]:
        msg = db.get(Message, message_id)
        if msg is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Message '{message_id}' not found.",
            )
        if msg.direction != "inbound":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only inbound messages can be retried.",
            )
        if msg.order_id is not None or msg.processing_status in ("PROCESSED", "NEEDS_CLARIFICATION"):
            return self._build_deduplicated_result(db, msg)

        raw_bytes: bytes | None = None
        text_val: str | None = None
        if msg.input_type == "text":
            text_val = msg.original_content
        else:
            if not msg.media_filename:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Original uploaded media file is missing for this message.",
                )
            upload_root = self.settings.upload_path.resolve()
            file_path = (upload_root / Path(msg.media_filename).name).resolve()
            if file_path.parent != upload_root or not file_path.is_file():
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Preserved upload file could not be found on disk.",
                )
            raw_bytes = file_path.read_bytes()

        return self._ingest_and_process_sync(
            db,
            retailer_id=msg.retailer_id,
            normalized_type=msg.input_type,
            text=text_val,
            language_hint=language_hint or msg.detected_language,
            raw_bytes=raw_bytes,
            declared_mime=msg.media_mime_type,
            filename=msg.media_filename,
            idempotency_key=msg.idempotency_key,
            existing_retry_msg=msg,
        )
