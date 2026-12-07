from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from backend.config import Settings, get_settings
from backend.models.models import Retailer
from backend.schemas.schemas import (
    BusinessValidationReport,
    CatalogueMatchResult,
    ExtractedOrderItem,
    InventoryCheckItem,
    OrderStatus,
    PricingLineItem,
)
from backend.services.credit_checker import check_retailer_credit
from backend.services.inventory import check_inventory_for_item
from backend.services.pricing import calculate_line_pricing


def evaluate_order_policies(
    db: Session,
    *,
    retailer: Retailer,
    extracted_items: list[ExtractedOrderItem],
    match_results: list[CatalogueMatchResult],
    delivery_date: str | None = None,
    settings: Settings | None = None,
) -> BusinessValidationReport:
    """Run deterministic inventory, pricing, credit, and order policy rules."""
    cfg = settings or get_settings()
    inventory_checks: list[InventoryCheckItem] = []
    pricing_breakdown: list[PricingLineItem] = []
    clarification_questions: list[dict[str, Any]] = []
    hold_reasons: list[str] = []

    subtotal_amount = 0.0
    total_discount_amount = 0.0
    total_amount = 0.0

    for item, match in zip(extracted_items, match_results):
        # Determine whether item can be deterministically resolved to a SKU & quantity
        is_confirmed_sku = (
            match.decision == "AUTO_MATCHED"
            and match.suggested_product is not None
            and not item.is_ambiguous
            and item.quantity is not None
        )

        product_id = match.suggested_product.product_id if (match.suggested_product and match.decision != "UNMATCHED") else None

        if item.is_ambiguous or item.quantity is None or match.decision != "AUTO_MATCHED":
            alts = [
                {
                    "product_id": alt.product_id,
                    "sku": alt.sku,
                    "name": alt.name,
                    "pack_size": alt.pack_size,
                    "unit": alt.unit,
                    "price": alt.selling_price,
                    "confidence": alt.final_confidence,
                }
                for alt in match.alternatives[:3]
            ]
            reason = item.ambiguity_reason or match.explanation
            clarification_questions.append(
                {
                    "mentioned_name": item.mentioned_name,
                    "requested_quantity": item.quantity,
                    "requested_unit": item.unit,
                    "decision": match.decision,
                    "confidence": match.confidence_score,
                    "reason": reason,
                    "candidates": alts,
                }
            )

        inv_product_id = match.suggested_product.product_id if (is_confirmed_sku and match.suggested_product) else None
        inv = check_inventory_for_item(
            db,
            product_id=inv_product_id,
            mentioned_name=item.mentioned_name,
            requested_quantity=item.quantity,
        )
        inventory_checks.append(inv)

        billable_qty = inv.allocatable_quantity if is_confirmed_sku else 0
        price_item = calculate_line_pricing(
            db,
            retailer_id=retailer.id,
            product_id=inv_product_id,
            mentioned_name=item.mentioned_name,
            billable_quantity=billable_qty,
        )
        pricing_breakdown.append(price_item)
        subtotal_amount = round(subtotal_amount + price_item.line_total + price_item.discount_amount, 2)
        total_discount_amount = round(total_discount_amount + price_item.discount_amount, 2)
        total_amount = round(total_amount + price_item.line_total, 2)

        # Even if SKU isn't auto-matched yet, check pricing if single high-score candidate exists for credit preview?
        # Wait: never price unconfirmed ambiguous SKUs! Only confirmed/auto-matched SKUs enter financial totals.
        if product_id and inv.status == "OUT_OF_STOCK":
            hold_reasons.append(f"Item '{inv.sku}' is out of stock.")

    credit_check = check_retailer_credit(retailer, total_amount)
    min_order_value = float(cfg.minimum_order_value_inr)
    minimum_order_met = total_amount >= min_order_value if not clarification_questions else True

    if clarification_questions or not extracted_items:
        recommended_status = OrderStatus.NEEDS_CLARIFICATION
        if not extracted_items:
            clarification_questions.append(
                {
                    "mentioned_name": "",
                    "reason": "No clear product items or quantities were detected in the message.",
                    "candidates": [],
                }
            )
    elif not credit_check.passed:
        recommended_status = OrderStatus.HELD
        hold_reasons.append(credit_check.reason)
    elif total_amount <= 0:
        recommended_status = OrderStatus.HELD
        hold_reasons.append("No fulfillable stock available for the requested items.")
    elif total_amount < min_order_value:
        recommended_status = OrderStatus.HELD
        hold_reasons.append(
            f"Order value INR {total_amount:,.2f} is below minimum wholesale order policy of INR {min_order_value:,.2f}."
        )
    else:
        recommended_status = OrderStatus.PENDING_APPROVAL

    # Delivery note policy check
    if delivery_date and "sunday" in delivery_date.lower():
        hold_reasons.append("Sunday delivery requested; dispatch shifts to Monday morning slot.")

    summary_parts = [
        f"Status={recommended_status.value}",
        f"Total=INR {total_amount:,.2f}",
        f"Credit={'PASS' if credit_check.passed else 'HOLD'}",
    ]
    if clarification_questions:
        summary_parts.append(f"Clarifications={len(clarification_questions)}")
    if hold_reasons:
        summary_parts.append(f"Holds={'; '.join(hold_reasons)}")

    return BusinessValidationReport(
        inventory_checks=inventory_checks,
        pricing_breakdown=pricing_breakdown,
        subtotal_amount=subtotal_amount,
        total_discount_amount=total_discount_amount,
        total_amount=total_amount,
        credit_check=credit_check,
        minimum_order_value=min_order_value,
        minimum_order_met=minimum_order_met,
        recommended_status=recommended_status,
        hold_reasons=hold_reasons,
        clarification_questions=clarification_questions,
        validation_summary=" | ".join(summary_parts),
    )
