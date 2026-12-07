from __future__ import annotations

from backend.models.models import Retailer
from backend.schemas.schemas import CreditCheckResult


def check_retailer_credit(retailer: Retailer, order_amount: float) -> CreditCheckResult:
    """Deterministically evaluate account status, credit limit, and outstanding balance."""
    credit_limit = round(float(retailer.credit_limit), 2)
    outstanding = round(float(retailer.outstanding_amount), 2)
    available_credit = round(max(0.0, credit_limit - outstanding), 2)
    amount = round(max(0.0, float(order_amount)), 2)
    projected = round(outstanding + amount, 2)
    exceeded_by = round(max(0.0, amount - available_credit), 2)

    if retailer.account_status != "ACTIVE":
        return CreditCheckResult(
            retailer_id=retailer.id,
            account_status=retailer.account_status,
            credit_limit=credit_limit,
            outstanding_amount=outstanding,
            available_credit=available_credit,
            order_amount=amount,
            projected_outstanding=projected,
            credit_exceeded_by=exceeded_by,
            passed=False,
            reason=(
                f"Retailer account status is '{retailer.account_status}'. "
                "Account must be ACTIVE before order approval."
            ),
        )

    if amount > available_credit:
        return CreditCheckResult(
            retailer_id=retailer.id,
            account_status=retailer.account_status,
            credit_limit=credit_limit,
            outstanding_amount=outstanding,
            available_credit=available_credit,
            order_amount=amount,
            projected_outstanding=projected,
            credit_exceeded_by=exceeded_by,
            passed=False,
            reason=(
                f"Credit limit exceeded: order value INR {amount:,.2f} exceeds available credit "
                f"INR {available_credit:,.2f} (limit INR {credit_limit:,.2f}, outstanding INR {outstanding:,.2f}) "
                f"by INR {exceeded_by:,.2f}."
            ),
        )

    return CreditCheckResult(
        retailer_id=retailer.id,
        account_status=retailer.account_status,
        credit_limit=credit_limit,
        outstanding_amount=outstanding,
        available_credit=available_credit,
        order_amount=amount,
        projected_outstanding=projected,
        credit_exceeded_by=0.0,
        passed=True,
        reason=(
            f"Credit check passed: order INR {amount:,.2f} is within available credit "
            f"INR {available_credit:,.2f}."
        ),
    )
