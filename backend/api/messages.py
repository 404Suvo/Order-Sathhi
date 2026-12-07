from __future__ import annotations

from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.config import get_settings
from backend.database.session import get_db
from backend.models.models import Message
from backend.schemas.schemas import AuditLogOut, GuardLogOut, MessageOut, MessageProcessResponse, OrderStatus
from backend.services.ingestion import UnifiedIngestionService
from backend.services.serializers import serialize_order_detail
from backend.services.websocket_manager import ws_manager

router = APIRouter(prefix="/api/v1", tags=["messages"])


@router.post("/messages", response_model=MessageProcessResponse, status_code=status.HTTP_201_CREATED)
async def submit_message(
    request: Request,
    db: Session = Depends(get_db),
):
    """Unified ingestion endpoint accepting JSON text orders OR multipart text/audio/image/pdf uploads."""
    content_type = (request.headers.get("content-type") or "").lower()

    retailer_id: Optional[str] = None
    input_type: str = "text"
    text: Optional[str] = None
    language_hint: Optional[str] = None
    idempotency_key: Optional[str] = request.headers.get("idempotency-key") or request.headers.get("x-idempotency-key")
    upload_file: Optional[UploadFile] = None

    if "application/json" in content_type:
        body = await request.json()
        if not isinstance(body, dict):
            raise HTTPException(status_code=400, detail="Invalid JSON payload.")
        retailer_id = body.get("retailer_id")
        input_type = str(body.get("input_type") or "text")
        text = body.get("text") or body.get("message_text")
        language_hint = body.get("language_hint")
        idempotency_key = body.get("idempotency_key") or idempotency_key
    else:
        form = await request.form()
        retailer_id = str(form.get("retailer_id") or "") or None
        input_type = str(form.get("input_type") or "text")
        raw_text_val = form.get("text") or form.get("message_text")
        text = str(raw_text_val) if raw_text_val is not None else None
        raw_lang = form.get("language_hint")
        language_hint = str(raw_lang) if raw_lang else None
        raw_idem = form.get("idempotency_key")
        idempotency_key = str(raw_idem) if raw_idem else idempotency_key
        maybe_file = form.get("file")
        if maybe_file is not None and hasattr(maybe_file, "read"):
            upload_file = maybe_file  # type: ignore[assignment]

    if not retailer_id:
        raise HTTPException(status_code=400, detail="retailer_id is required.")

    service = UnifiedIngestionService(settings=get_settings())
    result = await service.ingest_and_process(
        db,
        retailer_id=retailer_id,
        input_type=input_type,
        text=text,
        language_hint=language_hint,
        file=upload_file,
        idempotency_key=idempotency_key,
    )

    msg = result["message"]
    order = result["order"]
    reply_msg = result["reply_message"]
    guard_log = result["guard_log"]
    logs = result["activity_logs"]
    provider_status = result["provider_status"]

    if not provider_status.get("deduplicated"):
        await ws_manager.broadcast(
            "message_received",
            {"message_id": msg.id, "retailer_id": msg.retailer_id, "input_type": msg.input_type},
        )
        if order is not None:
            await ws_manager.broadcast(
                "order_extracted",
                {
                    "order_id": order.order_id,
                    "retailer_id": order.retailer_id,
                    "status": order.status,
                    "total_amount": order.total_amount,
                },
            )
            if order.status == OrderStatus.NEEDS_CLARIFICATION.value:
                await ws_manager.broadcast(
                    "clarification_requested",
                    {"order_id": order.order_id, "retailer_id": order.retailer_id, "status": order.status},
                )
            elif order.status == OrderStatus.HELD.value:
                await ws_manager.broadcast(
                    "order_held",
                    {"order_id": order.order_id, "retailer_id": order.retailer_id, "hold_reason": order.hold_reason},
                )
            elif order.status == OrderStatus.PENDING_APPROVAL.value:
                await ws_manager.broadcast(
                    "order_pending_approval",
                    {"order_id": order.order_id, "retailer_id": order.retailer_id, "total_amount": order.total_amount},
                )

    return MessageProcessResponse(
        message=MessageOut.model_validate(msg),
        order=serialize_order_detail(order) if order is not None else None,
        reply_message=MessageOut.model_validate(reply_msg) if reply_msg is not None else None,
        guard_log=GuardLogOut.model_validate(guard_log) if guard_log is not None else None,
        activity_logs=[AuditLogOut.model_validate(a) for a in logs],
        provider_status=provider_status,
    )


@router.post("/messages/{message_id}/retry", response_model=MessageProcessResponse)
async def retry_message(
    message_id: str,
    language_hint: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    """Retry processing a preserved failed/retryable inbound message without duplicating orders."""
    service = UnifiedIngestionService(settings=get_settings())
    result = await service.retry_failed_message(db, message_id=message_id, language_hint=language_hint)

    msg = result["message"]
    order = result["order"]
    reply_msg = result["reply_message"]
    guard_log = result["guard_log"]
    logs = result["activity_logs"]
    provider_status = result["provider_status"]

    if order is not None and not provider_status.get("deduplicated"):
        await ws_manager.broadcast(
            "order_extracted",
            {
                "order_id": order.order_id,
                "retailer_id": order.retailer_id,
                "status": order.status,
                "total_amount": order.total_amount,
            },
        )

    return MessageProcessResponse(
        message=MessageOut.model_validate(msg),
        order=serialize_order_detail(order) if order is not None else None,
        reply_message=MessageOut.model_validate(reply_msg) if reply_msg is not None else None,
        guard_log=GuardLogOut.model_validate(guard_log) if guard_log is not None else None,
        activity_logs=[AuditLogOut.model_validate(a) for a in logs],
        provider_status=provider_status,
    )


@router.get("/messages", response_model=list[MessageOut])
def list_messages(
    retailer_id: Optional[str] = Query(default=None),
    order_id: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    q = db.query(Message)
    if retailer_id:
        q = q.filter(Message.retailer_id == retailer_id)
    if order_id:
        q = q.filter(Message.order_id == order_id)
    rows = q.order_by(Message.timestamp.asc()).limit(limit).all()
    return [MessageOut.model_validate(r) for r in rows]


@router.get("/messages/{message_id}", response_model=MessageOut)
def get_message(message_id: str, db: Session = Depends(get_db)):
    msg = db.get(Message, message_id)
    if msg is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Message '{message_id}' not found.")
    return MessageOut.model_validate(msg)


@router.get("/uploads/{filename}")
def get_uploaded_media(filename: str):
    """Safely serve stored uploads using strict basename containment."""
    if Path(filename).name != filename or ".." in filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid filename.")
    settings = get_settings()
    root = settings.upload_path.resolve()
    target = (root / filename).resolve()
    if target.parent != root or not target.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Uploaded media file not found.")
    return FileResponse(path=target)
