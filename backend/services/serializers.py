from __future__ import annotations

from datetime import datetime

from backend.models.models import Order, Retailer
from backend.schemas.schemas import (
    ApprovalLogOut,
    AuditLogOut,
    GuardLogOut,
    MessageOut,
    OrderDetailOut,
    OrderItemOut,
    OrderSummaryOut,
    RetailerOut,
)


def _sort_dt(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.min
    return dt.replace(tzinfo=None) if dt.tzinfo is not None else dt


def serialize_order_summary(order: Order) -> OrderSummaryOut:
    retailer: Retailer | None = order.retailer
    return OrderSummaryOut(
        order_id=order.order_id,
        retailer_id=order.retailer_id,
        retailer_name=retailer.name if retailer else order.retailer_id,
        shop_name=retailer.shop_name if retailer else "",
        preferred_language=retailer.preferred_language if retailer else "en",
        status=order.status,
        approval_status=order.approval_status,
        total_amount=order.total_amount,
        item_count=len(order.items),
        delivery_date=order.delivery_date,
        hold_reason=order.hold_reason,
        created_at=order.created_at,
        updated_at=order.updated_at,
    )


def serialize_order_detail(order: Order) -> OrderDetailOut:
    summary = serialize_order_summary(order)
    return OrderDetailOut(
        **summary.model_dump(),
        special_instructions=order.special_instructions,
        validation_report_json=order.validation_report_json,
        clarification_questions_json=order.clarification_questions_json,
        retailer=RetailerOut.model_validate(order.retailer) if order.retailer else None,
        items=[OrderItemOut.from_orm_item(it) for it in order.items],
        messages=[MessageOut.model_validate(m) for m in sorted(order.messages, key=lambda x: _sort_dt(x.timestamp))],
        audit_logs=[AuditLogOut.model_validate(a) for a in sorted(order.audit_logs, key=lambda x: _sort_dt(x.created_at))],
        approval_logs=[ApprovalLogOut.model_validate(ap) for ap in sorted(order.approval_logs, key=lambda x: _sort_dt(x.created_at))],
        guard_logs=[GuardLogOut.model_validate(g) for g in sorted(order.guard_logs, key=lambda x: _sort_dt(x.timestamp))],
    )
