from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class OrderStatus(str, Enum):
    RECEIVED = "RECEIVED"
    EXTRACTED = "EXTRACTED"
    MATCHED = "MATCHED"
    VALIDATED = "VALIDATED"
    NEEDS_CLARIFICATION = "NEEDS_CLARIFICATION"
    HELD = "HELD"
    PENDING_APPROVAL = "PENDING_APPROVAL"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    CONFIRMED = "CONFIRMED"
    PARTIALLY_FULFILLED = "PARTIALLY_FULFILLED"


# ---------------------------------------------------------------------------
# Retailer Schemas
# ---------------------------------------------------------------------------


class RetailerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    shop_name: str
    city: str
    gstin: Optional[str] = None
    phone: str
    preferred_language: str
    credit_limit: float
    outstanding_amount: float
    available_credit: float
    account_status: str
    is_synthetic: bool
    created_at: datetime


class OrderBriefOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    order_id: str
    status: str
    approval_status: str
    total_amount: float
    delivery_date: Optional[str] = None
    created_at: datetime


class RetailerDetailOut(RetailerOut):
    orders: list[OrderBriefOut] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Product & Catalogue Schemas
# ---------------------------------------------------------------------------


class ProductAliasCreate(BaseModel):
    alias: str = Field(..., min_length=1, max_length=160)
    language: str = Field(default="en", max_length=16)


class ProductAliasOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: str
    alias: str
    language: str


class ProductCreate(BaseModel):
    id: Optional[str] = Field(default=None, max_length=32)
    sku: str = Field(..., min_length=2, max_length=64)
    name: str = Field(..., min_length=2, max_length=200)
    brand: str = Field(..., min_length=1, max_length=100)
    variant: Optional[str] = Field(default=None, max_length=100)
    pack_size: str = Field(..., min_length=1, max_length=64)
    units_per_box: int = Field(default=1, ge=1)
    unit: str = Field(..., min_length=1, max_length=32)
    selling_price: float = Field(..., ge=0.0)
    available_stock: int = Field(..., ge=0)
    category: str = Field(..., min_length=1, max_length=80)
    min_bulk_qty: Optional[int] = Field(default=None, ge=1)
    bulk_discount_pct: float = Field(default=0.0, ge=0.0, le=100.0)
    aliases: list[ProductAliasCreate] = Field(default_factory=list)


class ProductUpdate(BaseModel):
    sku: Optional[str] = Field(default=None, min_length=2, max_length=64)
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    brand: Optional[str] = Field(default=None, min_length=1, max_length=100)
    variant: Optional[str] = Field(default=None, max_length=100)
    pack_size: Optional[str] = Field(default=None, min_length=1, max_length=64)
    units_per_box: Optional[int] = Field(default=None, ge=1)
    unit: Optional[str] = Field(default=None, min_length=1, max_length=32)
    selling_price: Optional[float] = Field(default=None, ge=0.0)
    available_stock: Optional[int] = Field(default=None, ge=0)
    category: Optional[str] = Field(default=None, min_length=1, max_length=80)
    min_bulk_qty: Optional[int] = Field(default=None, ge=1)
    bulk_discount_pct: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    aliases: Optional[list[ProductAliasCreate]] = None


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    sku: str
    name: str
    brand: str
    variant: Optional[str] = None
    pack_size: str
    units_per_box: int
    unit: str
    selling_price: float
    available_stock: int
    category: str
    min_bulk_qty: Optional[int] = None
    bulk_discount_pct: float
    embedding_model: Optional[str] = None
    has_embedding: bool = False
    is_synthetic: bool
    aliases: list[ProductAliasOut] = Field(default_factory=list)

    @classmethod
    def from_orm_product(cls, product: Any, *, has_embedding: bool | None = None) -> ProductOut:
        resolved_has_embedding = bool(product.embedding_json) if has_embedding is None else has_embedding
        return cls(
            id=product.id,
            sku=product.sku,
            name=product.name,
            brand=product.brand,
            variant=product.variant,
            pack_size=product.pack_size,
            units_per_box=product.units_per_box,
            unit=product.unit,
            selling_price=product.selling_price,
            available_stock=product.available_stock,
            category=product.category,
            min_bulk_qty=product.min_bulk_qty,
            bulk_discount_pct=product.bulk_discount_pct,
            embedding_model=product.embedding_model,
            has_embedding=resolved_has_embedding,
            is_synthetic=product.is_synthetic,
            aliases=[ProductAliasOut.model_validate(a) for a in product.aliases],
        )


# ---------------------------------------------------------------------------
# Catalogue Matching Schemas
# ---------------------------------------------------------------------------


class CatalogueMatchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=400)
    unit_hint: Optional[str] = None
    brand_hint: Optional[str] = None
    pack_size_hint: Optional[str] = None
    top_k: int = Field(default=5, ge=1, le=20)


class CatalogueCandidate(BaseModel):
    product_id: str
    sku: str
    name: str
    brand: str
    pack_size: str
    unit: str
    units_per_box: int
    selling_price: float
    available_stock: int
    stage1_similarity: float
    rerank_score: float
    final_confidence: float
    match_explanation: str


class CatalogueMatchResult(BaseModel):
    mentioned_name: str
    suggested_product: Optional[CatalogueCandidate] = None
    sku: Optional[str] = None
    confidence_score: float
    decision: Literal["AUTO_MATCHED", "NEEDS_CONFIRMATION", "UNMATCHED"]
    matching_method: str
    provider_mode: Literal["real_inference", "local_fallback"]
    explanation: str
    alternatives: list[CatalogueCandidate] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Structured Extraction Schemas (Section 7)
# ---------------------------------------------------------------------------


class ExtractedOrderItem(BaseModel):
    mentioned_name: str = Field(..., min_length=1)
    quantity: Optional[int] = Field(default=None, ge=1)
    unit: Optional[str] = None
    brand: Optional[str] = None
    variant: Optional[str] = None
    pack_size: Optional[str] = None
    is_ambiguous: bool = False
    ambiguity_reason: Optional[str] = None


class ExtractedOrder(BaseModel):
    retailer_id: str
    language: Literal["bn", "hi", "en"]
    items: list[ExtractedOrderItem] = Field(default_factory=list)
    delivery_date: Optional[str] = None
    special_instructions: Optional[str] = None
    requires_clarification: bool = False
    clarification_reasons: list[str] = Field(default_factory=list)
    extraction_provider: str = "unavailable"


# ---------------------------------------------------------------------------
# Deterministic Business Rule Engine Schemas (Section 10)
# ---------------------------------------------------------------------------


class InventoryCheckItem(BaseModel):
    product_id: Optional[str] = None
    sku: Optional[str] = None
    mentioned_name: str
    requested_quantity: int
    available_stock: int
    allocatable_quantity: int
    status: Literal["AVAILABLE", "PARTIAL", "OUT_OF_STOCK", "UNMATCHED"]
    note: str


class PricingLineItem(BaseModel):
    product_id: Optional[str] = None
    sku: Optional[str] = None
    name: str
    quantity: int
    catalogue_price: float
    applied_unit_price: float
    price_source: Literal["catalogue", "retailer_special", "unavailable"]
    bulk_discount_pct: float = 0.0
    discount_amount: float = 0.0
    line_total: float = 0.0


class CreditCheckResult(BaseModel):
    retailer_id: str
    account_status: str
    credit_limit: float
    outstanding_amount: float
    available_credit: float
    order_amount: float
    projected_outstanding: float
    credit_exceeded_by: float = 0.0
    passed: bool
    reason: str


class BusinessValidationReport(BaseModel):
    inventory_checks: list[InventoryCheckItem] = Field(default_factory=list)
    pricing_breakdown: list[PricingLineItem] = Field(default_factory=list)
    subtotal_amount: float = 0.0
    total_discount_amount: float = 0.0
    total_amount: float = 0.0
    credit_check: CreditCheckResult
    minimum_order_value: float
    minimum_order_met: bool
    recommended_status: OrderStatus
    hold_reasons: list[str] = Field(default_factory=list)
    clarification_questions: list[dict[str, Any]] = Field(default_factory=list)
    validation_summary: str


# ---------------------------------------------------------------------------
# Messages, Orders, Logs & Approval Schemas
# ---------------------------------------------------------------------------


class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    retailer_id: str
    direction: str
    input_type: str
    original_content: str
    media_filename: Optional[str] = None
    media_mime_type: Optional[str] = None
    extracted_raw_text: Optional[str] = None
    normalized_text: Optional[str] = None
    detected_language: Optional[str] = None
    processing_status: str
    retry_count: int = 0
    error_message: Optional[str] = None
    extracted_payload_json: Optional[dict[str, Any]] = None
    order_id: Optional[str] = None
    timestamp: datetime


class OrderItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: str
    product_id: Optional[str] = None
    product_name: Optional[str] = None
    sku: Optional[str] = None
    mentioned_name: str
    requested_quantity: int
    requested_unit: Optional[str] = None
    approved_quantity: int
    unit_price: float
    discount_amount: float
    line_total: float
    match_confidence: float
    match_method: str
    match_explanation: Optional[str] = None
    candidates_json: Optional[list[dict[str, Any]]] = None
    fulfilment_status: str

    @classmethod
    def from_orm_item(cls, item: Any) -> OrderItemOut:
        return cls(
            id=item.id,
            order_id=item.order_id,
            product_id=item.product_id,
            product_name=item.product.name if item.product else None,
            sku=item.product.sku if item.product else None,
            mentioned_name=item.mentioned_name,
            requested_quantity=item.requested_quantity,
            requested_unit=item.requested_unit,
            approved_quantity=item.approved_quantity,
            unit_price=item.unit_price,
            discount_amount=item.discount_amount,
            line_total=item.line_total,
            match_confidence=item.match_confidence,
            match_method=item.match_method,
            match_explanation=item.match_explanation,
            candidates_json=item.candidates_json,
            fulfilment_status=item.fulfilment_status,
        )


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: Optional[str] = None
    message_id: Optional[str] = None
    retailer_id: Optional[str] = None
    step_name: str
    actor: str
    provider_mode: str
    status: str
    summary: str
    details_json: Optional[dict[str, Any]] = None
    created_at: datetime


class ApprovalLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: str
    action: str
    actor: str
    notes: Optional[str] = None
    previous_status: str
    new_status: str
    approved_items_snapshot_json: Optional[list[dict[str, Any]]] = None
    created_at: datetime


class GuardLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: Optional[str] = None
    message_id: Optional[str] = None
    retailer_id: Optional[str] = None
    generated_message: str
    guard_verdict: str
    guard_reason: str
    model_or_provider: str
    sie_raw_verdict: Optional[str] = None
    deterministic_checks_json: Optional[dict[str, Any]] = None
    timestamp: datetime


class OrderSummaryOut(BaseModel):
    order_id: str
    retailer_id: str
    retailer_name: str
    shop_name: str
    preferred_language: str
    status: str
    approval_status: str
    total_amount: float
    item_count: int
    delivery_date: Optional[str] = None
    hold_reason: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class OrderDetailOut(OrderSummaryOut):
    special_instructions: Optional[str] = None
    validation_report_json: Optional[dict[str, Any]] = None
    clarification_questions_json: Optional[list[dict[str, Any]]] = None
    retailer: Optional[RetailerOut] = None
    items: list[OrderItemOut] = Field(default_factory=list)
    messages: list[MessageOut] = Field(default_factory=list)
    audit_logs: list[AuditLogOut] = Field(default_factory=list)
    approval_logs: list[ApprovalLogOut] = Field(default_factory=list)
    guard_logs: list[GuardLogOut] = Field(default_factory=list)


class ApproveItemEdit(BaseModel):
    order_item_id: int
    approved_quantity: int = Field(..., ge=0)


class OrderApproveRequest(BaseModel):
    actor: str = Field(default="wholesaler_admin", min_length=1, max_length=80)
    notes: Optional[str] = Field(default=None, max_length=500)
    items: Optional[list[ApproveItemEdit]] = None
    confirmed: bool = False

    @field_validator("confirmed")
    @classmethod
    def must_confirm(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Explicit human confirmation (confirmed=true) is required to approve an order.")
        return v


class OrderRejectRequest(BaseModel):
    actor: str = Field(default="wholesaler_admin", min_length=1, max_length=80)
    reason: str = Field(..., min_length=3, max_length=500)
    hold_instead: bool = False
    confirmed: bool = False

    @field_validator("confirmed")
    @classmethod
    def must_confirm(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Explicit human confirmation (confirmed=true) is required to reject/hold an order.")
        return v


class OrderClarifyRequest(BaseModel):
    retailer_id: str = Field(..., min_length=1)
    message_text: str = Field(..., min_length=1, max_length=4000)
    language_hint: Optional[str] = None
    idempotency_key: Optional[str] = Field(default=None, max_length=128)


class MessageProcessResponse(BaseModel):
    message: MessageOut
    order: Optional[OrderDetailOut] = None
    reply_message: Optional[MessageOut] = None
    guard_log: Optional[GuardLogOut] = None
    activity_logs: list[AuditLogOut] = Field(default_factory=list)
    provider_status: dict[str, Any] = Field(default_factory=dict)


class DashboardStatsOut(BaseModel):
    total_orders: int
    pending_approvals: int
    confirmed_orders: int
    orders_on_hold: int
    needs_clarification: int
    rejected_orders: int
    total_confirmed_revenue: float
    pending_pipeline_value: float
    low_stock_alerts: list[ProductOut] = Field(default_factory=list)
    recent_orders: list[OrderSummaryOut] = Field(default_factory=list)
    recent_messages: list[MessageOut] = Field(default_factory=list)
    recent_activity: list[AuditLogOut] = Field(default_factory=list)
    system_capabilities: dict[str, Any] = Field(default_factory=dict)
