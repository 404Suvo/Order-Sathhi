from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database.session import Base


def utcnow() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


class Retailer(Base):
    __tablename__ = "retailers"
    __table_args__ = (
        CheckConstraint("credit_limit >= 0", name="ck_retailers_credit_limit_nonneg"),
        CheckConstraint("outstanding_amount >= 0", name="ck_retailers_outstanding_nonneg"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    shop_name: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    city: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    gstin: Mapped[str | None] = mapped_column(String(32), nullable=True)
    phone: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    preferred_language: Mapped[str] = mapped_column(String(8), nullable=False, default="en")
    credit_limit: Mapped[float] = mapped_column(Float, nullable=False, default=50000.0)
    outstanding_amount: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    account_status: Mapped[str] = mapped_column(String(24), nullable=False, default="ACTIVE")
    is_synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    messages: Mapped[list[Message]] = relationship(back_populates="retailer", cascade="all, delete-orphan")
    orders: Mapped[list[Order]] = relationship(back_populates="retailer", cascade="all, delete-orphan")
    special_prices: Mapped[list[RetailerPricing]] = relationship(
        back_populates="retailer", cascade="all, delete-orphan"
    )

    @property
    def available_credit(self) -> float:
        return max(0.0, round(self.credit_limit - self.outstanding_amount, 2))


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        CheckConstraint("selling_price >= 0", name="ck_products_price_nonneg"),
        CheckConstraint("available_stock >= 0", name="ck_products_stock_nonneg"),
        CheckConstraint("units_per_box >= 1", name="ck_products_units_per_box_pos"),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    sku: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    brand: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    variant: Mapped[str | None] = mapped_column(String(100), nullable=True)
    pack_size: Mapped[str] = mapped_column(String(64), nullable=False)
    units_per_box: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    unit: Mapped[str] = mapped_column(String(32), nullable=False)
    selling_price: Mapped[float] = mapped_column(Float, nullable=False)
    available_stock: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    category: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    min_bulk_qty: Mapped[int | None] = mapped_column(Integer, nullable=True)
    bulk_discount_pct: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    embedding_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    embedding_model: Mapped[str | None] = mapped_column(String(120), nullable=True)
    embedding_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    aliases: Mapped[list[ProductAlias]] = relationship(back_populates="product", cascade="all, delete-orphan")
    order_items: Mapped[list[OrderItem]] = relationship(back_populates="product")
    retailer_prices: Mapped[list[RetailerPricing]] = relationship(
        back_populates="product", cascade="all, delete-orphan"
    )


class ProductAlias(Base):
    __tablename__ = "product_aliases"
    __table_args__ = (UniqueConstraint("product_id", "alias", name="uq_product_alias"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    alias: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    language: Mapped[str] = mapped_column(String(16), nullable=False, default="en")

    product: Mapped[Product] = relationship(back_populates="aliases")


class RetailerPricing(Base):
    __tablename__ = "retailer_pricing"
    __table_args__ = (
        UniqueConstraint("retailer_id", "product_id", name="uq_retailer_product_price"),
        CheckConstraint("special_price >= 0", name="ck_retailer_special_price_nonneg"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    retailer_id: Mapped[str] = mapped_column(ForeignKey("retailers.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    special_price: Mapped[float] = mapped_column(Float, nullable=False)

    retailer: Mapped[Retailer] = relationship(back_populates="special_prices")
    product: Mapped[Product] = relationship(back_populates="retailer_prices")


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    retailer_id: Mapped[str] = mapped_column(ForeignKey("retailers.id", ondelete="CASCADE"), nullable=False, index=True)
    direction: Mapped[str] = mapped_column(String(16), nullable=False, default="inbound")
    input_type: Mapped[str] = mapped_column(String(16), nullable=False)
    original_content: Mapped[str] = mapped_column(Text, nullable=False)
    media_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    media_mime_type: Mapped[str | None] = mapped_column(String(120), nullable=True)
    extracted_raw_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    normalized_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    detected_language: Mapped[str | None] = mapped_column(String(16), nullable=True)
    processing_status: Mapped[str] = mapped_column(String(32), nullable=False, default="RECEIVED")
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True, index=True)
    content_hash: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    retry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    extracted_payload_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    order_id: Mapped[str | None] = mapped_column(
        ForeignKey("orders.order_id", ondelete="SET NULL"), nullable=True, index=True
    )
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    retailer: Mapped[Retailer] = relationship(back_populates="messages")
    order: Mapped[Order | None] = relationship(back_populates="messages", foreign_keys=[order_id])


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (CheckConstraint("total_amount >= 0", name="ck_orders_total_nonneg"),)

    order_id: Mapped[str] = mapped_column(String(48), primary_key=True)
    retailer_id: Mapped[str] = mapped_column(ForeignKey("retailers.id", ondelete="CASCADE"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="RECEIVED", index=True)
    total_amount: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    delivery_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    approval_status: Mapped[str] = mapped_column(String(24), nullable=False, default="PENDING", index=True)
    special_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    hold_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    validation_report_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    clarification_questions_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    agent_interaction_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    retailer: Mapped[Retailer] = relationship(back_populates="orders")
    items: Mapped[list[OrderItem]] = relationship(back_populates="order", cascade="all, delete-orphan")
    messages: Mapped[list[Message]] = relationship(
        back_populates="order", foreign_keys="Message.order_id"
    )
    audit_logs: Mapped[list[AuditLog]] = relationship(back_populates="order", cascade="all, delete-orphan")
    approval_logs: Mapped[list[ApprovalLog]] = relationship(back_populates="order", cascade="all, delete-orphan")
    guard_logs: Mapped[list[GuardLog]] = relationship(back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"
    __table_args__ = (
        CheckConstraint("requested_quantity >= 0", name="ck_order_items_req_nonneg"),
        CheckConstraint("approved_quantity >= 0", name="ck_order_items_app_nonneg"),
        CheckConstraint("unit_price >= 0", name="ck_order_items_price_nonneg"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.order_id", ondelete="CASCADE"), nullable=False, index=True)
    product_id: Mapped[str | None] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"), nullable=True, index=True
    )
    mentioned_name: Mapped[str] = mapped_column(String(200), nullable=False)
    requested_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    requested_unit: Mapped[str | None] = mapped_column(String(32), nullable=True)
    approved_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    unit_price: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    discount_amount: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    line_total: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    match_confidence: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    match_method: Mapped[str] = mapped_column(String(64), nullable=False, default="unmatched")
    match_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    candidates_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    fulfilment_status: Mapped[str] = mapped_column(String(32), nullable=False, default="PENDING")

    order: Mapped[Order] = relationship(back_populates="items")
    product: Mapped[Product | None] = relationship(back_populates="order_items")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str | None] = mapped_column(
        ForeignKey("orders.order_id", ondelete="CASCADE"), nullable=True, index=True
    )
    message_id: Mapped[str | None] = mapped_column(
        ForeignKey("messages.id", ondelete="SET NULL"), nullable=True, index=True
    )
    retailer_id: Mapped[str | None] = mapped_column(
        ForeignKey("retailers.id", ondelete="SET NULL"), nullable=True, index=True
    )
    step_name: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    actor: Mapped[str] = mapped_column(String(64), nullable=False, default="system")
    provider_mode: Mapped[str] = mapped_column(String(32), nullable=False, default="deterministic")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="success")
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    details_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    order: Mapped[Order | None] = relationship(back_populates="audit_logs")


class ApprovalLog(Base):
    __tablename__ = "approval_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str] = mapped_column(ForeignKey("orders.order_id", ondelete="CASCADE"), nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    actor: Mapped[str] = mapped_column(String(80), nullable=False, default="wholesaler")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    previous_status: Mapped[str] = mapped_column(String(32), nullable=False)
    new_status: Mapped[str] = mapped_column(String(32), nullable=False)
    approved_items_snapshot_json: Mapped[list[dict[str, Any]] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    order: Mapped[Order] = relationship(back_populates="approval_logs")


class GuardLog(Base):
    __tablename__ = "guard_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[str | None] = mapped_column(
        ForeignKey("orders.order_id", ondelete="CASCADE"), nullable=True, index=True
    )
    message_id: Mapped[str | None] = mapped_column(
        ForeignKey("messages.id", ondelete="SET NULL"), nullable=True, index=True
    )
    retailer_id: Mapped[str | None] = mapped_column(
        ForeignKey("retailers.id", ondelete="SET NULL"), nullable=True, index=True
    )
    generated_message: Mapped[str] = mapped_column(Text, nullable=False)
    guard_verdict: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    guard_reason: Mapped[str] = mapped_column(Text, nullable=False)
    model_or_provider: Mapped[str] = mapped_column(String(120), nullable=False)
    sie_raw_verdict: Mapped[str | None] = mapped_column(String(120), nullable=True)
    deterministic_checks_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    order: Mapped[Order | None] = relationship(back_populates="guard_logs")
