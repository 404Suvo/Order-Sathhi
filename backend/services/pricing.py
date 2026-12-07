from __future__ import annotations

from sqlalchemy.orm import Session

from backend.models.models import Product, RetailerPricing
from backend.schemas.schemas import PricingLineItem


def calculate_line_pricing(
    db: Session,
    *,
    retailer_id: str,
    product_id: str | None,
    mentioned_name: str,
    billable_quantity: int,
) -> PricingLineItem:
    """Deterministically compute SKU unit price (retailer-specific or catalogue) and bulk discount."""
    if not product_id:
        return PricingLineItem(
            product_id=None,
            sku=None,
            name=mentioned_name,
            quantity=billable_quantity,
            catalogue_price=0.0,
            applied_unit_price=0.0,
            price_source="unavailable",
            bulk_discount_pct=0.0,
            discount_amount=0.0,
            line_total=0.0,
        )

    product = db.get(Product, product_id)
    if product is None:
        return PricingLineItem(
            product_id=product_id,
            sku=None,
            name=mentioned_name,
            quantity=billable_quantity,
            catalogue_price=0.0,
            applied_unit_price=0.0,
            price_source="unavailable",
            bulk_discount_pct=0.0,
            discount_amount=0.0,
            line_total=0.0,
        )

    special = (
        db.query(RetailerPricing)
        .filter(
            RetailerPricing.retailer_id == retailer_id,
            RetailerPricing.product_id == product_id,
        )
        .first()
    )

    catalogue_price = float(product.selling_price)
    if special is not None:
        applied_unit_price = float(special.special_price)
        price_source = "retailer_special"
    else:
        applied_unit_price = catalogue_price
        price_source = "catalogue"

    qty = max(0, int(billable_quantity))
    gross = round(applied_unit_price * qty, 2)

    discount_pct = 0.0
    if product.min_bulk_qty and qty >= product.min_bulk_qty and product.bulk_discount_pct > 0:
        discount_pct = float(product.bulk_discount_pct)

    discount_amount = round(gross * (discount_pct / 100.0), 2)
    line_total = round(max(0.0, gross - discount_amount), 2)

    return PricingLineItem(
        product_id=product.id,
        sku=product.sku,
        name=product.name,
        quantity=qty,
        catalogue_price=catalogue_price,
        applied_unit_price=applied_unit_price,
        price_source=price_source,  # type: ignore[arg-type]
        bulk_discount_pct=discount_pct,
        discount_amount=discount_amount,
        line_total=line_total,
    )
