from __future__ import annotations

from sqlalchemy.orm import Session

from backend.models.models import Product
from backend.schemas.schemas import InventoryCheckItem


def check_inventory_for_item(
    db: Session,
    *,
    product_id: str | None,
    mentioned_name: str,
    requested_quantity: int | None,
) -> InventoryCheckItem:
    """Deterministically evaluate inventory availability against SQLite stock."""
    qty = requested_quantity or 0
    if not product_id:
        return InventoryCheckItem(
            product_id=None,
            sku=None,
            mentioned_name=mentioned_name,
            requested_quantity=qty,
            available_stock=0,
            allocatable_quantity=0,
            status="UNMATCHED",
            note="Product could not be matched unambiguously to a catalogue SKU.",
        )

    product = db.get(Product, product_id)
    if product is None:
        return InventoryCheckItem(
            product_id=product_id,
            sku=None,
            mentioned_name=mentioned_name,
            requested_quantity=qty,
            available_stock=0,
            allocatable_quantity=0,
            status="UNMATCHED",
            note=f"Product ID '{product_id}' not found in catalogue.",
        )

    available = max(0, int(product.available_stock))
    if qty <= 0:
        return InventoryCheckItem(
            product_id=product.id,
            sku=product.sku,
            mentioned_name=mentioned_name,
            requested_quantity=0,
            available_stock=available,
            allocatable_quantity=0,
            status="AVAILABLE" if available > 0 else "OUT_OF_STOCK",
            note=f"Awaiting valid quantity (current stock: {available} {product.unit}).",
        )

    if available >= qty:
        return InventoryCheckItem(
            product_id=product.id,
            sku=product.sku,
            mentioned_name=mentioned_name,
            requested_quantity=qty,
            available_stock=available,
            allocatable_quantity=qty,
            status="AVAILABLE",
            note=f"Sufficient stock ({available} {product.unit} available).",
        )

    if available > 0:
        return InventoryCheckItem(
            product_id=product.id,
            sku=product.sku,
            mentioned_name=mentioned_name,
            requested_quantity=qty,
            available_stock=available,
            allocatable_quantity=available,
            status="PARTIAL",
            note=f"Partial stock only: requested {qty}, available {available} {product.unit}.",
        )

    return InventoryCheckItem(
        product_id=product.id,
        sku=product.sku,
        mentioned_name=mentioned_name,
        requested_quantity=qty,
        available_stock=0,
        allocatable_quantity=0,
        status="OUT_OF_STOCK",
        note=f"{product.name} ({product.sku}) is currently out of stock.",
    )
