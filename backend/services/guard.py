from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from backend.schemas.schemas import OrderStatus
from backend.services.sie_client import OrderSaathiSIEClient

# Unauthorized confirmation claims prohibited unless order is explicitly APPROVED/CONFIRMED
_UNAUTHORIZED_CONFIRMATION_PATTERNS = [
    re.compile(r"\border\s+(?:is|has been|was)\s+confirmed\b", re.IGNORECASE),
    re.compile(r"\byour\s+order\s+is\s+confirmed\b", re.IGNORECASE),
    re.compile(r"\bconfirmed\s+for\s+dispatch\b", re.IGNORECASE),
    re.compile(r"\bdispatched\s+already\b", re.IGNORECASE),
    re.compile(r"অর্ডার\s*(?:কনফার্ম|নিশ্চিত)\s*(?:হয়েছে|করা হয়েছে)", re.UNICODE),
    re.compile(r"ऑर्डर\s*(?:कन्फर्म|पक्का)\s*हो\s*गया", re.UNICODE),
]

_SECRET_OR_UNSAFE_PATTERNS = [
    re.compile(r"(?:AIza|sk-sie-)[A-Za-z0-9_\-]{10,}"),
    re.compile(r"\bcredit\s+limit\s+waived\b", re.IGNORECASE),
]

_MONEY_PATTERN = re.compile(r"(?:INR|Rs\.?|₹)\s*([0-9,]+(?:\.[0-9]{1,2})?)", re.IGNORECASE)


@dataclass(slots=True)
class GuardEvaluation:
    verdict: str  # "PASSED" | "BLOCKED" | "REWRITTEN"
    final_message: str
    reason: str
    model_or_provider: str
    sie_raw_verdict: str | None
    deterministic_checks: dict[str, Any]
    blocked_draft: str | None = None


def build_safe_grounded_reply(
    *,
    language: str,
    order_id: str | None,
    order_status: str,
    verified_total_amount: float,
    items_summary: list[str],
    clarification_questions: list[dict[str, Any]],
    hold_reason: str | None,
) -> str:
    """Deterministic, strictly grounded multilingual reply generator (never overclaims status or totals)."""
    lang = language if language in {"bn", "hi", "en"} else "en"
    items_text = ", ".join(items_summary) if items_summary else "your requested items"

    if order_status == OrderStatus.CONFIRMED.value or order_status == OrderStatus.PARTIALLY_FULFILLED.value:
        if lang == "bn":
            return (
                f"নমস্কার! আপনার অর্ডার {order_id} অনুমোদিত ও নিশ্চিত হয়েছে। "
                f"আইটেম: {items_text}। মোট অনুমোদিত মূল্য: ₹{verified_total_amount:,.2f}।"
            )
        if lang == "hi":
            return (
                f"नमस्ते! आपका ऑर्डर {order_id} स्वीकृत और कन्फर्म हो गया है। "
                f"आइटम: {items_text}। कुल राशि: ₹{verified_total_amount:,.2f}।"
            )
        return (
            f"Hello! Your order {order_id} has been approved and confirmed by the wholesaler. "
            f"Items: {items_text}. Confirmed total: INR {verified_total_amount:,.2f}."
        )

    if order_status == OrderStatus.REJECTED.value:
        reason_note = hold_reason or "policy or stock constraints"
        if lang == "bn":
            return f"নমস্কার, আপনার অর্ডার {order_id} বাতিল করা হয়েছে। কারণ: {reason_note}।"
        if lang == "hi":
            return f"नमस्ते, आपका ऑर्डर {order_id} अस्वीकार कर दिया गया है। कारण: {reason_note}।"
        return f"Hello, your order {order_id} was rejected by the wholesaler. Reason: {reason_note}."

    if order_status == OrderStatus.HELD.value:
        reason_note = hold_reason or "Credit limit or business policy check requires review."
        if lang == "bn":
            return (
                f"নমস্কার, আপনার অর্ডার অনুরোধ {order_id} (মূল্য ₹{verified_total_amount:,.2f}) বর্তমানে হোল্ডে রাখা হয়েছে। "
                f"কারণ: {reason_note}। হোলসেলার অনুমোদনের আগে অর্ডার কনফার্ম করা যাবে না।"
            )
        if lang == "hi":
            return (
                f"नमस्ते, आपका ऑर्डर अनुरोध {order_id} (राशि ₹{verified_total_amount:,.2f}) अभी होल्ड पर रखा गया है। "
                f"कारण: {reason_note}। पेमेंट/क्रेडिट क्लियर होने और होलसेलर की मंजूरी के बाद ही यह आगे बढ़ेगा।"
            )
        return (
            f"Hello, your order request {order_id} (INR {verified_total_amount:,.2f}) is currently ON HOLD. "
            f"Reason: {reason_note}. It cannot be confirmed until resolved and approved by the wholesaler."
        )

    if order_status == OrderStatus.NEEDS_CLARIFICATION.value:
        q_lines: list[str] = []
        for q in clarification_questions[:3]:
            cands = q.get("candidates") or []
            cand_names = ", ".join(c.get("name", "") for c in cands[:3] if c.get("name"))
            mentioned = q.get("mentioned_name") or "item"
            if cand_names:
                q_lines.append(f"'{mentioned}' ({cand_names})")
            else:
                q_lines.append(f"'{mentioned}': {q.get('reason', 'please clarify quantity/product')}")
        q_str = "; ".join(q_lines) if q_lines else "product name and quantity"

        if lang == "bn":
            return (
                f"নমস্কার! আপনার অর্ডার {order_id or ''} সম্পূর্ণ করতে অনুগ্রহ করে নিশ্চিত করুন: {q_str}। "
                "নিশ্চিত না হওয়া পর্যন্ত কোনো পণ্য ধরে নেওয়া হয়নি।"
            )
        if lang == "hi":
            return (
                f"नमस्ते! कृपया अपना ऑर्डर {order_id or ''} पूरा करने के लिए स्पष्ट करें कि आपको कौन सा उत्पाद/मात्रा चाहिए: {q_str}। "
                "जब तक आप कन्फर्म नहीं करेंगे, हम खुद से कोई ब्रांड नहीं चुनेंगे।"
            )
        return (
            f"Hello! Before preparing order {order_id or ''} for wholesaler approval, please clarify: {q_str}."
        )

    # PENDING_APPROVAL and pre-approval states
    if lang == "bn":
        return (
            f"নমস্কার! আপনার অর্ডার অনুরোধ {order_id} গ্রহণ করা হয়েছে এবং হোলসেলার অনুমোদনের অপেক্ষায় রয়েছে। "
            f"আইটেম: {items_text}। আনুমানিক মোট মূল্য: ₹{verified_total_amount:,.2f}। অনুমোদনের পর জানানো হবে।"
        )
    if lang == "hi":
        return (
            f"नमस्ते! आपका ऑर्डर अनुरोध {order_id} प्राप्त हो गया है और होलसेलर की मंजूरी की प्रतीक्षा में है। "
            f"आइटम: {items_text}। कुल अनुमानित राशि: ₹{verified_total_amount:,.2f}। मंजूरी के बाद कन्फर्म किया जाएगा।"
        )
    return (
        f"Hello! Your order request {order_id} has been received and is awaiting wholesaler approval. "
        f"Items: {items_text}. Order total: INR {verified_total_amount:,.2f}."
    )


class OutgoingMessageGuard:
    """Validates every outgoing retailer message using deterministic safeguards + verified SIE Guard."""

    def __init__(self, sie_client: OrderSaathiSIEClient | None = None) -> None:
        self.sie = sie_client or OrderSaathiSIEClient()

    def _run_deterministic_checks(
        self,
        *,
        message_text: str,
        order_status: str,
        verified_total_amount: float,
    ) -> tuple[bool, list[str], dict[str, Any]]:
        violations: list[str] = []

        # 1. Prevent unauthorized order confirmation when not approved/confirmed
        is_confirmed_state = order_status in {
            OrderStatus.APPROVED.value,
            OrderStatus.CONFIRMED.value,
            OrderStatus.PARTIALLY_FULFILLED.value,
        }
        unauthorized_claim = False
        if not is_confirmed_state:
            for pat in _UNAUTHORIZED_CONFIRMATION_PATTERNS:
                if pat.search(message_text):
                    unauthorized_claim = True
                    violations.append(
                        f"Unauthorized confirmation claim detected while order status is '{order_status}'."
                    )
                    break

        # 2. Prevent financial amount hallucination
        financial_mismatch = False
        mentioned_amounts: list[float] = []
        for match in _MONEY_PATTERN.finditer(message_text):
            raw_num = match.group(1).replace(",", "")
            try:
                val = float(raw_num)
                mentioned_amounts.append(val)
            except ValueError:
                continue

        if mentioned_amounts and verified_total_amount >= 0:
            # Allow mentioning verified_total_amount, available_credit, or credit_limit only if close to verified total
            # Wait: if order is HELD for credit, message might cite available credit too, so check if ALL numbers are bogus only when status is PENDING_APPROVAL/CONFIRMED
            if order_status in {OrderStatus.PENDING_APPROVAL.value, OrderStatus.CONFIRMED.value, OrderStatus.PARTIALLY_FULFILLED.value}:
                if all(abs(amt - verified_total_amount) > 1.0 for amt in mentioned_amounts):
                    financial_mismatch = True
                    violations.append(
                        f"Financial mismatch: message cites {mentioned_amounts}, verified total is {verified_total_amount:,.2f}."
                    )

        # 3. Secret leakage or policy override check
        unsafe_content = False
        for pat in _SECRET_OR_UNSAFE_PATTERNS:
            if pat.search(message_text):
                unsafe_content = True
                violations.append("Unsafe content or policy override phrase detected.")
                break

        # 4. Empty message check
        if not message_text.strip():
            violations.append("Outgoing message is empty.")

        checks = {
            "order_status": order_status,
            "is_confirmed_state": is_confirmed_state,
            "unauthorized_confirmation_claim": unauthorized_claim,
            "mentioned_amounts": mentioned_amounts,
            "verified_total_amount": verified_total_amount,
            "financial_mismatch": financial_mismatch,
            "unsafe_content": unsafe_content,
        }
        return (len(violations) == 0), violations, checks

    def validate_and_guard(
        self,
        *,
        draft_message: str,
        retailer_message: str,
        language: str,
        order_id: str | None,
        order_status: str,
        verified_total_amount: float,
        items_summary: list[str],
        clarification_questions: list[dict[str, Any]],
        hold_reason: str | None,
    ) -> GuardEvaluation:
        det_ok, violations, checks = self._run_deterministic_checks(
            message_text=draft_message,
            order_status=order_status,
            verified_total_amount=verified_total_amount,
        )

        # Run verified SIE guard capability ONLY if configured and supported by /v1/models
        sie_result = self.sie.guard_message(
            retailer_message=retailer_message,
            outgoing_message=draft_message,
            order_context={
                "order_id": order_id,
                "status": order_status,
                "verified_total_amount_inr": verified_total_amount,
                "hold_reason": hold_reason,
            },
        )
        sie_used = bool(sie_result["ok"])
        sie_safe = sie_result["safe"] if sie_used else True
        sie_raw = sie_result.get("raw_verdict")
        provider_label = (
            f"sie:{sie_result['model']}+deterministic_policy_guard"
            if sie_used
            else "deterministic_local_policy_guard"
        )

        if not det_ok or not sie_safe:
            all_reasons = list(violations)
            if sie_used and not sie_safe:
                all_reasons.append(sie_result.get("reason", "Blocked by SIE guard model."))

            safe_rewrite = build_safe_grounded_reply(
                language=language,
                order_id=order_id,
                order_status=order_status,
                verified_total_amount=verified_total_amount,
                items_summary=items_summary,
                clarification_questions=clarification_questions,
                hold_reason=hold_reason,
            )
            # Re-verify the safe rewrite deterministically
            recheck_ok, recheck_violations, recheck_details = self._run_deterministic_checks(
                message_text=safe_rewrite,
                order_status=order_status,
                verified_total_amount=verified_total_amount,
            )
            if not recheck_ok:
                # Ultra-safe fallback string
                safe_rewrite = (
                    f"Order reference {order_id or 'request'} status: {order_status}. "
                    "Please contact the wholesaler desk for details."
                )

            return GuardEvaluation(
                verdict="REWRITTEN",
                final_message=safe_rewrite,
                reason="; ".join(all_reasons),
                model_or_provider=provider_label,
                sie_raw_verdict=sie_raw,
                deterministic_checks={**checks, "recheck_ok": recheck_ok, "recheck_violations": recheck_violations},
                blocked_draft=draft_message,
            )

        return GuardEvaluation(
            verdict="PASSED",
            final_message=draft_message,
            reason="Passed deterministic policy guard" + (" and SIE Guard." if sie_used else " (SIE Guard unconfigured)."),
            model_or_provider=provider_label,
            sie_raw_verdict=sie_raw,
            deterministic_checks=checks,
            blocked_draft=None,
        )
