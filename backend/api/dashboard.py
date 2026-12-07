from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session, defer, joinedload, load_only, selectinload

from backend.config import get_settings
from backend.database.session import get_db
from backend.models.models import AuditLog, Message, Order, OrderItem, Product
from backend.schemas.schemas import AuditLogOut, DashboardStatsOut, MessageOut, OrderStatus, ProductOut
from backend.services.serializers import serialize_order_summary
from backend.services.sie_client import OrderSaathiSIEClient

router = APIRouter(prefix="/api/v1", tags=["dashboard"])


@router.get("/dashboard/stats", response_model=DashboardStatsOut)
def get_dashboard_stats(db: Session = Depends(get_db)):
    # Aggregate counts and sums in SQL without hydrating full Order rows or JSON blobs
    status_rows = (
        db.query(
            Order.status,
            func.count(Order.order_id),
            func.coalesce(func.sum(Order.total_amount), 0.0),
        )
        .group_by(Order.status)
        .all()
    )

    confirmed_statuses = {
        OrderStatus.CONFIRMED.value,
        OrderStatus.PARTIALLY_FULFILLED.value,
        OrderStatus.APPROVED.value,
    }
    total_orders = 0
    pending_approvals = 0
    confirmed_orders = 0
    orders_on_hold = 0
    needs_clarification = 0
    rejected_orders = 0
    total_confirmed_revenue = 0.0
    pending_pipeline_value = 0.0

    for st, cnt, amt in status_rows:
        count_i = int(cnt or 0)
        amount_f = float(amt or 0.0)
        total_orders += count_i
        if st == OrderStatus.PENDING_APPROVAL.value:
            pending_approvals += count_i
            pending_pipeline_value += amount_f
        elif st in confirmed_statuses:
            confirmed_orders += count_i
            total_confirmed_revenue += amount_f
        elif st == OrderStatus.HELD.value:
            orders_on_hold += count_i
        elif st == OrderStatus.NEEDS_CLARIFICATION.value:
            needs_clarification += count_i
        elif st == OrderStatus.REJECTED.value:
            rejected_orders += count_i

    recent_orders_rows = (
        db.query(Order)
        .options(
            defer(Order.validation_report_json),
            defer(Order.clarification_questions_json),
            joinedload(Order.retailer),
            selectinload(Order.items).load_only(OrderItem.id, OrderItem.order_id),
        )
        .order_by(Order.created_at.desc())
        .limit(8)
        .all()
    )

    low_stock_rows = (
        db.query(Product, Product.embedding_json.is_not(None))
        .options(
            defer(Product.embedding_json),
            selectinload(Product.aliases),
        )
        .filter(Product.available_stock <= 15)
        .order_by(Product.available_stock.asc())
        .all()
    )

    recent_msgs = db.query(Message).order_by(Message.timestamp.desc()).limit(10).all()
    recent_logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(15).all()
    settings = get_settings()

    return DashboardStatsOut(
        total_orders=total_orders,
        pending_approvals=pending_approvals,
        confirmed_orders=confirmed_orders,
        orders_on_hold=orders_on_hold,
        needs_clarification=needs_clarification,
        rejected_orders=rejected_orders,
        total_confirmed_revenue=round(total_confirmed_revenue, 2),
        pending_pipeline_value=round(pending_pipeline_value, 2),
        low_stock_alerts=[ProductOut.from_orm_product(p, has_embedding=bool(has_emb)) for p, has_emb in low_stock_rows],
        recent_orders=[serialize_order_summary(o) for o in recent_orders_rows],
        recent_messages=[MessageOut.model_validate(m) for m in recent_msgs],
        recent_activity=[AuditLogOut.model_validate(a) for a in recent_logs],
        system_capabilities={
            "gemini_configured": settings.gemini_configured,
            "gemini_model": settings.gemini_model,
            "gemini_transcribe_model": settings.gemini_transcribe_model,
            "sie_configured": settings.sie_configured,
            "sie_encode_model": settings.sie_encode_model,
            "sie_score_model": settings.sie_score_model,
            "sie_guard_model": settings.sie_guard_model,
            "synthetic_seed_notice": "Database seeded with synthetic Indian wholesale demo data.",
        },
    )


@router.get("/agent/activity", response_model=list[AuditLogOut])
def get_agent_activity(
    order_id: Optional[str] = Query(default=None),
    provider_mode: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
):
    q = db.query(AuditLog)
    if order_id:
        q = q.filter(AuditLog.order_id == order_id)
    if provider_mode:
        q = q.filter(AuditLog.provider_mode == provider_mode)
    rows = q.order_by(AuditLog.created_at.desc(), AuditLog.id.desc()).limit(limit).all()
    return [AuditLogOut.model_validate(r) for r in rows]


@router.get("/health")
def health_check():
    settings = get_settings()
    sie = OrderSaathiSIEClient(settings)
    guard_ok, guard_model, guard_note = sie.check_guard_support() if sie.is_configured else (False, None, "SIE unconfigured")
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "gemini_configured": settings.gemini_configured,
        "sie_configured": settings.sie_configured,
        "sie_guard_verified": guard_ok,
        "sie_guard_model": guard_model,
        "sie_guard_note": guard_note,
    }
