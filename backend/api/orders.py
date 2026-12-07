from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session, defer, joinedload, selectinload

from backend.database.session import get_db
from backend.models.models import Message, Order, OrderItem, Retailer
from backend.schemas.schemas import (
    AuditLogOut,
    GuardLogOut,
    MessageOut,
    MessageProcessResponse,
    OrderApproveRequest,
    OrderClarifyRequest,
    OrderDetailOut,
    OrderRejectRequest,
    OrderStatus,
    OrderSummaryOut,
)
from backend.services.agent import OrderApprovalService, OrderSaathiAgent
from backend.services.serializers import serialize_order_detail, serialize_order_summary
from backend.services.websocket_manager import ws_manager

router = APIRouter(prefix="/api/v1", tags=["orders"])


@router.get("/orders", response_model=list[OrderSummaryOut])
def list_orders(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    retailer_id: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(Order).options(
        defer(Order.validation_report_json),
        defer(Order.clarification_questions_json),
        joinedload(Order.retailer),
        selectinload(Order.items).load_only(OrderItem.id, OrderItem.order_id),
    )
    if status_filter:
        q = q.filter(Order.status == status_filter)
    if retailer_id:
        q = q.filter(Order.retailer_id == retailer_id)
    orders = q.order_by(Order.created_at.desc()).all()
    if search:
        s = search.lower().strip()
        orders = [
            o
            for o in orders
            if s in o.order_id.lower()
            or (o.retailer and (s in o.retailer.name.lower() or s in o.retailer.shop_name.lower()))
        ]
    return [serialize_order_summary(o) for o in orders]


@router.get("/orders/{order_id}", response_model=OrderDetailOut)
def get_order(order_id: str, db: Session = Depends(get_db)):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Order '{order_id}' not found.")
    return serialize_order_detail(order)


@router.post("/orders/{order_id}/approve", response_model=OrderDetailOut)
async def approve_order(
    order_id: str,
    payload: OrderApproveRequest,
    db: Session = Depends(get_db),
):
    service = OrderApprovalService()
    try:
        order, _reply_msg, _guard_log, _approval_log = service.approve_order(
            db, order_id=order_id, req=payload
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RuntimeError as exc:
        detail = str(exc)
        code = status.HTTP_409_CONFLICT if "Duplicate" in detail or "already" in detail else status.HTTP_422_UNPROCESSABLE_CONTENT
        # Broadcast hold event if credit/stock failure moved order to HELD
        fresh = db.get(Order, order_id)
        if fresh and fresh.status == OrderStatus.HELD.value:
            await ws_manager.broadcast(
                "order_held",
                {"order_id": fresh.order_id, "retailer_id": fresh.retailer_id, "hold_reason": fresh.hold_reason},
            )
        raise HTTPException(status_code=code, detail=detail) from exc

    await ws_manager.broadcast(
        "order_approved",
        {
            "order_id": order.order_id,
            "retailer_id": order.retailer_id,
            "status": order.status,
            "total_amount": order.total_amount,
        },
    )
    return serialize_order_detail(order)


@router.post("/orders/{order_id}/reject", response_model=OrderDetailOut)
async def reject_order(
    order_id: str,
    payload: OrderRejectRequest,
    db: Session = Depends(get_db),
):
    service = OrderApprovalService()
    try:
        order, _reply_msg, _guard_log, _approval_log = service.reject_or_hold_order(
            db, order_id=order_id, req=payload
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc

    event_name = "order_held" if payload.hold_instead else "order_rejected"
    await ws_manager.broadcast(
        event_name,
        {
            "order_id": order.order_id,
            "retailer_id": order.retailer_id,
            "status": order.status,
            "reason": payload.reason,
        },
    )
    return serialize_order_detail(order)


@router.post("/orders/{order_id}/clarify", response_model=MessageProcessResponse)
async def clarify_order(
    order_id: str,
    payload: OrderClarifyRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Order '{order_id}' not found.")
    retailer = db.get(Retailer, payload.retailer_id)
    if retailer is None or retailer.id != order.retailer_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Retailer does not match this order.",
        )

    idem_key = (
        payload.idempotency_key
        or request.headers.get("idempotency-key")
        or request.headers.get("x-idempotency-key")
    )
    agent = OrderSaathiAgent()
    updated_order, reply_msg, guard_log, logs, provider_status = await run_in_threadpool(
        agent.clarify_order,
        db,
        order=order,
        retailer=retailer,
        clarification_text=payload.message_text,
        language_hint=payload.language_hint,
        idempotency_key=idem_key,
    )

    if updated_order is not None and not provider_status.get("extraction_failed") and not provider_status.get("deduplicated"):
        await ws_manager.broadcast(
            "order_extracted",
            {
                "order_id": updated_order.order_id,
                "retailer_id": updated_order.retailer_id,
                "status": updated_order.status,
                "total_amount": updated_order.total_amount,
            },
        )
        if updated_order.status == OrderStatus.PENDING_APPROVAL.value:
            await ws_manager.broadcast(
                "order_pending_approval",
                {"order_id": updated_order.order_id, "total_amount": updated_order.total_amount},
            )
        elif updated_order.status == OrderStatus.HELD.value:
            await ws_manager.broadcast(
                "order_held",
                {"order_id": updated_order.order_id, "hold_reason": updated_order.hold_reason},
            )

    inbound_id = provider_status.get("inbound_message_id")
    inbound_msg = db.get(Message, inbound_id) if inbound_id else None
    if inbound_msg is None and updated_order is not None:
        inbound_candidates = [m for m in updated_order.messages if m.direction == "inbound"]
        inbound_msg = sorted(inbound_candidates, key=lambda m: m.timestamp)[-1] if inbound_candidates else reply_msg
    assert inbound_msg is not None

    return MessageProcessResponse(
        message=MessageOut.model_validate(inbound_msg),
        order=serialize_order_detail(updated_order) if updated_order is not None else None,
        reply_message=MessageOut.model_validate(reply_msg) if reply_msg is not None else None,
        guard_log=GuardLogOut.model_validate(guard_log) if guard_log is not None else None,
        activity_logs=[AuditLogOut.model_validate(a) for a in logs],
        provider_status=provider_status,
    )
