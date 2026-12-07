from __future__ import annotations

import hashlib
import json
import logging
import re
import threading
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

from google import genai
from sqlalchemy import update
from sqlalchemy.orm import Session

from backend.config import Settings, get_settings
from backend.models.models import (
    ApprovalLog,
    AuditLog,
    GuardLog,
    Message,
    Order,
    OrderItem,
    Product,
    Retailer,
)
from backend.prompts.prompts import AGENT_SYSTEM_PROMPT
from backend.schemas.schemas import (
    BusinessValidationReport,
    CatalogueMatchResult,
    ExtractedOrder,
    OrderApproveRequest,
    OrderRejectRequest,
    OrderStatus,
)
from backend.services.catalogue_matcher import CatalogueMatcherService
from backend.services.credit_checker import check_retailer_credit
from backend.services.extraction import OrderExtractionService
from backend.services.gemini_client import GeminiCallError, GeminiGateway
from backend.services.guard import OutgoingMessageGuard, build_safe_grounded_reply
from backend.services.inventory import check_inventory_for_item
from backend.services.language import normalize_message_text
from backend.services.order_validator import evaluate_order_policies
from backend.services.pricing import calculate_line_pricing
from backend.services.sie_client import OrderSaathiSIEClient

logger = logging.getLogger(__name__)
_CLARIFY_LOCK_GUARD = threading.Lock()
_CLARIFY_LOCKS: dict[str, threading.Lock] = {}


def _get_clarify_lock(key: str) -> threading.Lock:
    with _CLARIFY_LOCK_GUARD:
        lock = _CLARIFY_LOCKS.get(key)
        if lock is None:
            lock = threading.Lock()
            _CLARIFY_LOCKS[key] = lock
        return lock


def _gen_id(prefix: str) -> str:
    stamp = datetime.now(UTC).strftime("%Y%m%d%H%M%S")
    return f"{prefix}-{stamp}-{uuid4().hex[:6].upper()}"


def record_audit_log(
    db: Session,
    *,
    step_name: str,
    actor: str,
    provider_mode: str,
    status: str,
    summary: str,
    order_id: str | None = None,
    message_id: str | None = None,
    retailer_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    entry = AuditLog(
        order_id=order_id,
        message_id=message_id,
        retailer_id=retailer_id,
        step_name=step_name,
        actor=actor,
        provider_mode=provider_mode,
        status=status,
        summary=summary,
        details_json=details,
    )
    db.add(entry)
    db.flush()
    return entry


class AgentToolkit:
    """Controlled backend tool surface exposed to Gemini tool calling and deterministic execution."""

    def __init__(
        self,
        db: Session,
        *,
        retailer: Retailer,
        matcher: CatalogueMatcherService,
        guard: OutgoingMessageGuard,
        settings: Settings,
        source_message: Message,
    ) -> None:
        self.db = db
        self.retailer = retailer
        self.matcher = matcher
        self.guard = guard
        self.settings = settings
        self.source_message = source_message

        # Track tool outcomes inside current agent run so deterministic validation always holds
        self.tool_audit_events: list[AuditLog] = []
        self.match_cache: dict[str, CatalogueMatchResult] = {}
        self.last_validation_report: BusinessValidationReport | None = None
        self.created_order: Order | None = None
        self.guard_log: GuardLog | None = None
        self.sent_reply_message: Message | None = None

    def get_retailer_profile(self, retailer_id: str | None = None) -> dict[str, Any]:
        target = self.db.get(Retailer, retailer_id or self.retailer.id)
        if target is None:
            return {"error": f"Retailer '{retailer_id}' not found."}
        return {
            "id": target.id,
            "name": target.name,
            "shop_name": target.shop_name,
            "city": target.city,
            "preferred_language": target.preferred_language,
            "credit_limit": target.credit_limit,
            "outstanding_amount": target.outstanding_amount,
            "available_credit": target.available_credit,
            "account_status": target.account_status,
        }

    def search_catalogue(
        self,
        query: str,
        unit_hint: str | None = None,
        brand_hint: str | None = None,
        pack_size_hint: str | None = None,
        is_ambiguous_hint: bool = False,
    ) -> dict[str, Any]:
        res = self.matcher.match_query(
            self.db,
            mentioned_name=query,
            unit_hint=unit_hint,
            brand_hint=brand_hint,
            pack_size_hint=pack_size_hint,
            is_ambiguous_hint=is_ambiguous_hint,
        )
        self.match_cache[query] = res
        return res.model_dump()

    def check_inventory(self, product_id: str | None, mentioned_name: str, requested_quantity: int) -> dict[str, Any]:
        res = check_inventory_for_item(
            self.db,
            product_id=product_id,
            mentioned_name=mentioned_name,
            requested_quantity=requested_quantity,
        )
        return res.model_dump()

    def get_retailer_pricing(self, product_id: str, quantity: int = 1) -> dict[str, Any]:
        res = calculate_line_pricing(
            self.db,
            retailer_id=self.retailer.id,
            product_id=product_id,
            mentioned_name=product_id,
            billable_quantity=quantity,
        )
        return res.model_dump()

    def check_credit_limit(self, order_amount: float) -> dict[str, Any]:
        res = check_retailer_credit(self.retailer, order_amount)
        return res.model_dump()

    def calculate_order_total(self, line_items: list[dict[str, Any]]) -> dict[str, Any]:
        total = 0.0
        lines: list[dict[str, Any]] = []
        for li in line_items:
            p = calculate_line_pricing(
                self.db,
                retailer_id=self.retailer.id,
                product_id=li.get("product_id"),
                mentioned_name=str(li.get("mentioned_name") or ""),
                billable_quantity=int(li.get("quantity") or 0),
            )
            lines.append(p.model_dump())
            total = round(total + p.line_total, 2)
        return {"lines": lines, "total_amount": total}

    def evaluate_order_rules(
        self,
        extracted_order: ExtractedOrder,
        match_results: list[CatalogueMatchResult],
    ) -> BusinessValidationReport:
        report = evaluate_order_policies(
            self.db,
            retailer=self.retailer,
            extracted_items=extracted_order.items,
            match_results=match_results,
            delivery_date=extracted_order.delivery_date,
            settings=self.settings,
        )
        self.last_validation_report = report
        return report

    def request_clarification(self, order: Order, questions: list[dict[str, Any]]) -> dict[str, Any]:
        order.status = OrderStatus.NEEDS_CLARIFICATION.value
        order.approval_status = "NOT_READY"
        order.clarification_questions_json = questions
        self.db.flush()
        return {"status": order.status, "questions": questions}

    def create_pending_order(
        self,
        *,
        extracted_order: ExtractedOrder,
        match_results: list[CatalogueMatchResult],
        report: BusinessValidationReport,
        existing_order: Order | None = None,
        agent_interaction_id: str | None = None,
    ) -> Order:
        order = existing_order
        if order is None:
            order = Order(
                order_id=_gen_id("ORD"),
                retailer_id=self.retailer.id,
                status=report.recommended_status.value,
                total_amount=report.total_amount,
                delivery_date=extracted_order.delivery_date,
                special_instructions=extracted_order.special_instructions,
                approval_status=(
                    "HELD"
                    if report.recommended_status == OrderStatus.HELD
                    else ("NOT_READY" if report.recommended_status == OrderStatus.NEEDS_CLARIFICATION else "PENDING")
                ),
                hold_reason="; ".join(report.hold_reasons) if report.hold_reasons else None,
                validation_report_json=report.model_dump(mode="json"),
                clarification_questions_json=report.clarification_questions or None,
                agent_interaction_id=agent_interaction_id,
            )
            self.db.add(order)
            self.db.flush()
        else:
            order.items.clear()
            self.db.flush()
            order.status = report.recommended_status.value
            order.total_amount = report.total_amount
            order.delivery_date = extracted_order.delivery_date or order.delivery_date
            order.special_instructions = extracted_order.special_instructions or order.special_instructions
            order.approval_status = (
                "HELD"
                if report.recommended_status == OrderStatus.HELD
                else ("NOT_READY" if report.recommended_status == OrderStatus.NEEDS_CLARIFICATION else "PENDING")
            )
            order.hold_reason = "; ".join(report.hold_reasons) if report.hold_reasons else None
            order.validation_report_json = report.model_dump(mode="json")
            order.clarification_questions_json = report.clarification_questions or None
            if agent_interaction_id:
                order.agent_interaction_id = agent_interaction_id

        for item, match, inv, price in zip(
            extracted_order.items,
            match_results,
            report.inventory_checks,
            report.pricing_breakdown,
        ):
            is_auto = (
                match.decision == "AUTO_MATCHED"
                and match.suggested_product is not None
                and not item.is_ambiguous
                and item.quantity is not None
            )
            fulfilment_status = inv.status if is_auto else "NEEDS_CLARIFICATION"
            db_item = OrderItem(
                order_id=order.order_id,
                product_id=inv.product_id if is_auto else None,
                mentioned_name=item.mentioned_name,
                requested_quantity=item.quantity or 0,
                requested_unit=item.unit,
                approved_quantity=inv.allocatable_quantity if is_auto else 0,
                unit_price=price.applied_unit_price,
                discount_amount=price.discount_amount,
                line_total=price.line_total,
                match_confidence=match.confidence_score,
                match_method=match.matching_method,
                match_explanation=match.explanation,
                candidates_json=[c.model_dump() for c in match.alternatives[:4]],
                fulfilment_status=fulfilment_status,
            )
            self.db.add(db_item)

        self.source_message.order_id = order.order_id
        self.db.flush()
        self.created_order = order
        return order

    def send_guarded_message(
        self,
        *,
        order: Order,
        draft_message: str,
        language: str,
        report: BusinessValidationReport,
    ) -> tuple[Message, GuardLog]:
        items_summary = [
            f"{p.name} x {p.quantity}" for p in report.pricing_breakdown if p.product_id and p.quantity > 0
        ]
        guard_eval = self.guard.validate_and_guard(
            draft_message=draft_message,
            retailer_message=self.source_message.original_content,
            language=language,
            order_id=order.order_id,
            order_status=order.status,
            verified_total_amount=order.total_amount,
            items_summary=items_summary,
            clarification_questions=report.clarification_questions,
            hold_reason=order.hold_reason,
        )

        guard_log = GuardLog(
            order_id=order.order_id,
            message_id=self.source_message.id,
            retailer_id=self.retailer.id,
            generated_message=guard_eval.blocked_draft or guard_eval.final_message,
            guard_verdict=guard_eval.verdict,
            guard_reason=guard_eval.reason,
            model_or_provider=guard_eval.model_or_provider,
            sie_raw_verdict=guard_eval.sie_raw_verdict,
            deterministic_checks_json={
                **guard_eval.deterministic_checks,
                "delivered_message": guard_eval.final_message,
            },
        )
        self.db.add(guard_log)
        self.db.flush()

        reply_msg = Message(
            id=_gen_id("MSG"),
            retailer_id=self.retailer.id,
            direction="outbound",
            input_type="text",
            original_content=guard_eval.final_message,
            normalized_text=guard_eval.final_message,
            detected_language=language,
            processing_status="SENT_GUARDED",
            order_id=order.order_id,
        )
        self.db.add(reply_msg)
        self.db.flush()

        self.guard_log = guard_log
        self.sent_reply_message = reply_msg
        return reply_msg, guard_log


GEMINI_TOOLS_SPEC: list[dict[str, Any]] = [
    {
        "type": "function",
        "name": "get_retailer_profile",
        "description": "Retrieve retailer profile, preferred language, account status, credit limit, and outstanding dues.",
        "parameters": {
            "type": "object",
            "properties": {"retailer_id": {"type": "string"}},
        },
    },
    {
        "type": "function",
        "name": "search_catalogue",
        "description": "Search the wholesaler SKU catalogue using two-stage semantic retrieval and attribute validation.",
        "parameters": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "unit_hint": {"type": "string"},
                "brand_hint": {"type": "string"},
                "pack_size_hint": {"type": "string"},
            },
            "required": ["query"],
        },
    },
    {
        "type": "function",
        "name": "check_inventory",
        "description": "Check live SQLite stock for a matched product ID and requested quantity.",
        "parameters": {
            "type": "object",
            "properties": {
                "product_id": {"type": "string"},
                "mentioned_name": {"type": "string"},
                "requested_quantity": {"type": "integer"},
            },
            "required": ["product_id", "mentioned_name", "requested_quantity"],
        },
    },
    {
        "type": "function",
        "name": "get_retailer_pricing",
        "description": "Get database-verified selling price, retailer-specific negotiated price, and bulk discount.",
        "parameters": {
            "type": "object",
            "properties": {
                "product_id": {"type": "string"},
                "quantity": {"type": "integer"},
            },
            "required": ["product_id", "quantity"],
        },
    },
    {
        "type": "function",
        "name": "check_credit_limit",
        "description": "Check whether an order total passes the retailer's credit limit and account status.",
        "parameters": {
            "type": "object",
            "properties": {"order_amount": {"type": "number"}},
            "required": ["order_amount"],
        },
    },
    {
        "type": "function",
        "name": "calculate_order_total",
        "description": "Calculate authoritative line totals and grand order total from verified product IDs.",
        "parameters": {
            "type": "object",
            "properties": {
                "line_items": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "product_id": {"type": "string"},
                            "mentioned_name": {"type": "string"},
                            "quantity": {"type": "integer"},
                        },
                    },
                }
            },
            "required": ["line_items"],
        },
    },
]


class OrderSaathiAgent:
    """End-to-end OrderSaathi orchestrator combining Gemini tool-calling, SIE matching, deterministic business rules, and Guard."""

    def __init__(
        self,
        settings: Settings | None = None,
        sie_client: OrderSaathiSIEClient | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.sie = sie_client or OrderSaathiSIEClient(self.settings)
        self.matcher = CatalogueMatcherService(self.sie, self.settings)
        self.extractor = OrderExtractionService(self.settings, self.sie)
        self.guard = OutgoingMessageGuard(self.sie)

    def _run_gemini_reply_and_tools(
        self,
        *,
        toolkit: AgentToolkit,
        extracted_order: ExtractedOrder,
        match_results: list[CatalogueMatchResult],
        report: BusinessValidationReport,
        previous_interaction_id: str | None,
    ) -> tuple[str | None, str | None]:
        """Run Gemini Interactions API with controlled backend tools to draft a grounded multilingual reply."""
        if not self.settings.gemini_configured:
            return None, None

        gateway = GeminiGateway(self.settings)
        if gateway.is_in_cooldown(self.settings.gemini_model) is not None:
            return None, None

        context_blob = {
            "retailer_id": toolkit.retailer.id,
            "retailer_name": toolkit.retailer.shop_name or toolkit.retailer.name,
            "target_language": extracted_order.language,
            "extracted_items": [i.model_dump() for i in extracted_order.items],
            "catalogue_matches": [
                {
                    "mentioned": m.mentioned_name,
                    "decision": m.decision,
                    "sku": m.sku,
                    "confidence": m.confidence_score,
                    "alternatives": [a.name for a in m.alternatives[:3]],
                }
                for m in match_results
            ],
            "deterministic_validation_report": report.model_dump(mode="json"),
        }
        prompt = (
            f"Process this wholesale order state and produce a clear, polite retailer reply in language '{extracted_order.language}' "
            "(bn=Bengali script, hi=Hindi Devanagari, en=English).\n"
            "You may call tools if you want to double-check retailer profile, stock, pricing, or credit, "
            "then write ONLY the final outgoing retailer message.\n"
            f"Verified backend context:\n{json.dumps(context_blob, ensure_ascii=False)}"
        )

        try:
            kwargs: dict[str, Any] = {
                "model": self.settings.gemini_model,
                "system_instruction": AGENT_SYSTEM_PROMPT,
                "input": prompt,
                "tools": GEMINI_TOOLS_SPEC,
                "generation_config": {"thinking_level": "low", "max_output_tokens": 1024},
            }
            if previous_interaction_id:
                kwargs["previous_interaction_id"] = previous_interaction_id

            interaction = gateway.create_interaction(client_cls=genai.Client, max_retries=1, **kwargs)
            last_id = interaction.id

            # Bounded tool execution loop (up to 4 hops)
            for _ in range(4):
                tool_calls = [s for s in (interaction.steps or []) if getattr(s, "type", None) == "function_call"]
                if not tool_calls:
                    break
                results_payload = []
                for tc in tool_calls:
                    fn_name = tc.name
                    args = tc.arguments or {}
                    if fn_name == "get_retailer_profile":
                        out = toolkit.get_retailer_profile(args.get("retailer_id"))
                    elif fn_name == "search_catalogue":
                        out = toolkit.search_catalogue(
                            args.get("query", ""),
                            unit_hint=args.get("unit_hint"),
                            brand_hint=args.get("brand_hint"),
                            pack_size_hint=args.get("pack_size_hint"),
                        )
                    elif fn_name == "check_inventory":
                        out = toolkit.check_inventory(
                            args.get("product_id"),
                            args.get("mentioned_name", ""),
                            int(args.get("requested_quantity") or 0),
                        )
                    elif fn_name == "get_retailer_pricing":
                        out = toolkit.get_retailer_pricing(
                            args.get("product_id", ""),
                            int(args.get("quantity") or 1),
                        )
                    elif fn_name == "check_credit_limit":
                        out = toolkit.check_credit_limit(float(args.get("order_amount") or 0.0))
                    elif fn_name == "calculate_order_total":
                        out = toolkit.calculate_order_total(args.get("line_items") or [])
                    else:
                        out = {"error": f"Unknown or restricted tool: {fn_name}"}

                    results_payload.append(
                        {
                            "type": "function_result",
                            "call_id": tc.id,
                            "name": fn_name,
                            "result": json.dumps(out, ensure_ascii=False),
                        }
                    )

                interaction = gateway.create_interaction(
                    client_cls=genai.Client,
                    max_retries=1,
                    model=self.settings.gemini_model,
                    previous_interaction_id=last_id,
                    tools=GEMINI_TOOLS_SPEC,
                    input=results_payload,
                    generation_config={"thinking_level": "low", "max_output_tokens": 1024},
                )
                last_id = interaction.id

            text = (interaction.output_text or "").strip()
            return (text or None), last_id
        except (GeminiCallError, Exception) as exc:
            logger.warning("Gemini agent interaction failed, falling back to grounded template: %s", exc)
            return None, None

    def process_message(
        self,
        db: Session,
        *,
        retailer: Retailer,
        message: Message,
        raw_text: str,
        language_hint: str | None = None,
        existing_order: Order | None = None,
    ) -> tuple[Order, Message, GuardLog, list[AuditLog], dict[str, Any]]:
        logs: list[AuditLog] = []

        # 1. Message received audit
        logs.append(
            record_audit_log(
                db,
                step_name="MESSAGE_RECEIVED",
                actor="system",
                provider_mode="deterministic",
                status="success",
                summary=f"Received {message.input_type} message from {retailer.shop_name or retailer.name} ({retailer.id}).",
                message_id=message.id,
                retailer_id=retailer.id,
                order_id=existing_order.order_id if existing_order else None,
            )
        )

        # 2. Language detection & normalization
        norm = normalize_message_text(raw_text, language_hint=language_hint or retailer.preferred_language)
        message.detected_language = norm.detected_language
        message.normalized_text = norm.normalized_text
        message.processing_status = "NORMALIZED"
        db.flush()

        logs.append(
            record_audit_log(
                db,
                step_name="LANGUAGE_DETECTED",
                actor="language_normalizer",
                provider_mode="deterministic",
                status="success",
                summary=(
                    f"Detected language '{norm.detected_language}' ({norm.detected_script}, "
                    f"conf={norm.language_confidence:.2f})."
                ),
                message_id=message.id,
                retailer_id=retailer.id,
                details={
                    "detected_language": norm.detected_language,
                    "script": norm.detected_script,
                    "normalized_text": norm.normalized_text,
                },
            )
        )

        # 3. Structured Order Extraction
        extracted_order, extract_meta = self.extractor.extract_order(
            retailer_id=retailer.id,
            normalized_text=norm.normalized_text,
            original_text=raw_text,
            detected_language=norm.detected_language,
        )
        if extracted_order is None:
            # Preserve incoming message & never fabricate/create an order when Gemini fails
            is_retryable = bool(extract_meta.get("retryable", False))
            err_msg = str(extract_meta.get("fallback_reason") or "Gemini order extraction failed.")
            message.processing_status = "RETRYABLE_FAILURE" if is_retryable else "FAILED"
            message.error_message = err_msg
            db.flush()

            step = "GEMINI_RATE_LIMITED" if extract_meta.get("status_code") == 429 else "EXTRACTION_FAILED"
            logs.append(
                record_audit_log(
                    db,
                    step_name=step,
                    actor=extract_meta["extraction_provider"],
                    provider_mode="error",
                    status="error",
                    summary=err_msg,
                    order_id=existing_order.order_id if existing_order else None,
                    message_id=message.id,
                    retailer_id=retailer.id,
                    details=extract_meta,
                )
            )
            db.commit()
            db.refresh(message)
            provider_status = {
                "gemini_configured": self.settings.gemini_configured,
                "sie_configured": self.settings.sie_configured,
                "extraction_mode": "error",
                "extraction_provider": extract_meta["extraction_provider"],
                "extraction_failed": True,
                "retryable": is_retryable,
                "status_code": extract_meta.get("status_code"),
                "error_code": extract_meta.get("error_code"),
                "retry_after_seconds": extract_meta.get("retry_after_seconds"),
                "quota_type": extract_meta.get("quota_type"),
                "unavailable_reason": err_msg,
                "inbound_message_id": message.id,
            }
            return existing_order, None, None, logs, provider_status

        message.extracted_payload_json = extracted_order.model_dump(mode="json")
        message.processing_status = "EXTRACTED"
        message.error_message = None
        db.flush()

        logs.append(
            record_audit_log(
                db,
                step_name="EXTRACTION_COMPLETED",
                actor=extract_meta["extraction_provider"],
                provider_mode=extract_meta["provider_mode"],
                status="warning" if extracted_order.requires_clarification else "success",
                summary=f"Extracted {len(extracted_order.items)} order line(s) via {extract_meta['extraction_provider']}.",
                message_id=message.id,
                retailer_id=retailer.id,
                details={"extracted_order": extracted_order.model_dump(mode="json"), **extract_meta},
            )
        )

        # 4. Two-stage Catalogue Matching (SIE Encode + SIE Score or documented local fallback)
        toolkit = AgentToolkit(
            db,
            retailer=retailer,
            matcher=self.matcher,
            guard=self.guard,
            settings=self.settings,
            source_message=message,
        )

        match_results: list[CatalogueMatchResult] = []
        for item in extracted_order.items:
            m_res = self.matcher.match_query(
                db,
                mentioned_name=item.mentioned_name,
                unit_hint=item.unit,
                brand_hint=item.brand,
                pack_size_hint=item.pack_size,
                is_ambiguous_hint=item.is_ambiguous,
            )
            match_results.append(m_res)

        any_real_sie = any(m.provider_mode == "real_inference" for m in match_results)
        any_sie_reranked = any(m.matching_method == "sie_encode_score" for m in match_results)
        if any_sie_reranked:
            cat_summary = f"Matched {len(match_results)} item(s) against catalogue (SIE Encode + Score)."
            cat_actor = "sie_encode_score"
        elif any_real_sie:
            cat_summary = f"Matched {len(match_results)} item(s) against catalogue (SIE Encode Stage 1; Stage 2 reranker unavailable)."
            cat_actor = "sie_encode_only"
        elif self.sie.is_configured:
            cat_summary = f"Matched {len(match_results)} item(s) against catalogue (local lexical fallback — SIE request failed)."
            cat_actor = "fallback_local_lexical"
        else:
            cat_summary = f"Matched {len(match_results)} item(s) against catalogue (local lexical fallback — SIE unconfigured)."
            cat_actor = "fallback_local_lexical"

        logs.append(
            record_audit_log(
                db,
                step_name="CATALOGUE_SEARCHED",
                actor=cat_actor,
                provider_mode="real_inference" if any_real_sie else "local_fallback",
                status="success",
                summary=cat_summary,
                message_id=message.id,
                retailer_id=retailer.id,
                details={
                    "matches": [
                        {
                            "mentioned_name": m.mentioned_name,
                            "sku": m.sku,
                            "confidence": m.confidence_score,
                            "decision": m.decision,
                            "method": m.matching_method,
                            "provider_mode": m.provider_mode,
                        }
                        for m in match_results
                    ]
                },
            )
        )
        if any_sie_reranked:
            resolved_score_model = self.sie.resolve_score_model()
            logs.append(
                record_audit_log(
                    db,
                    step_name="SIE_RERANKING_COMPLETED",
                    actor="sie_score",
                    provider_mode="real_inference",
                    status="success",
                    summary=f"Completed SIE Score reranking ({resolved_score_model}) for {len(match_results)} item(s).",
                    message_id=message.id,
                    retailer_id=retailer.id,
                )
            )

        # 5. Deterministic Inventory, Pricing, Credit & Order Policy Rules
        report = toolkit.evaluate_order_rules(extracted_order, match_results)

        logs.append(
            record_audit_log(
                db,
                step_name="STOCK_CHECKED",
                actor="inventory_service",
                provider_mode="deterministic",
                status="success",
                summary=f"Checked inventory for {len(report.inventory_checks)} item(s).",
                message_id=message.id,
                retailer_id=retailer.id,
                details={"inventory_checks": [c.model_dump() for c in report.inventory_checks]},
            )
        )
        logs.append(
            record_audit_log(
                db,
                step_name="CREDIT_CHECKED",
                actor="credit_checker",
                provider_mode="deterministic",
                status="success" if report.credit_check.passed else "blocked",
                summary=report.credit_check.reason,
                message_id=message.id,
                retailer_id=retailer.id,
                details=report.credit_check.model_dump(),
            )
        )
        logs.append(
            record_audit_log(
                db,
                step_name="BUSINESS_RULES_EVALUATED",
                actor="order_validator",
                provider_mode="deterministic",
                status="warning" if report.recommended_status != OrderStatus.PENDING_APPROVAL else "success",
                summary=report.validation_summary,
                message_id=message.id,
                retailer_id=retailer.id,
                details={"recommended_status": report.recommended_status.value, "hold_reasons": report.hold_reasons},
            )
        )

        # 6. Draft reply via Gemini tool-calling agent (if configured) or grounded template
        draft_reply, interaction_id = self._run_gemini_reply_and_tools(
            toolkit=toolkit,
            extracted_order=extracted_order,
            match_results=match_results,
            report=report,
            previous_interaction_id=existing_order.agent_interaction_id if existing_order else None,
        )

        # 7. Persist Order Draft (never confirmed without wholesaler approval)
        order = toolkit.create_pending_order(
            extracted_order=extracted_order,
            match_results=match_results,
            report=report,
            existing_order=existing_order,
            agent_interaction_id=interaction_id,
        )

        # Attach order_id retroactively to logs in this run
        for log_entry in logs:
            log_entry.order_id = order.order_id

        if not draft_reply:
            items_summary = [
                f"{p.name} x {p.quantity}" for p in report.pricing_breakdown if p.product_id and p.quantity > 0
            ]
            draft_reply = build_safe_grounded_reply(
                language=extracted_order.language,
                order_id=order.order_id,
                order_status=order.status,
                verified_total_amount=order.total_amount,
                items_summary=items_summary,
                clarification_questions=report.clarification_questions,
                hold_reason=order.hold_reason,
            )

        # 8. Execute Outgoing Message Safety Guard
        reply_message, guard_log = toolkit.send_guarded_message(
            order=order,
            draft_message=draft_reply,
            language=extracted_order.language,
            report=report,
        )

        logs.append(
            record_audit_log(
                db,
                step_name="GUARD_EXECUTED",
                actor=guard_log.model_or_provider,
                provider_mode="real_inference" if guard_log.model_or_provider.startswith("sie:") else "deterministic",
                status="blocked" if guard_log.guard_verdict == "BLOCKED" else "success",
                summary=f"Guard verdict: {guard_log.guard_verdict} ({guard_log.guard_reason})",
                order_id=order.order_id,
                message_id=message.id,
                retailer_id=retailer.id,
                details={"guard_log_id": guard_log.id, "verdict": guard_log.guard_verdict},
            )
        )

        final_step = (
            "CLARIFICATION_REQUESTED"
            if order.status == OrderStatus.NEEDS_CLARIFICATION.value
            else ("ORDER_HELD" if order.status == OrderStatus.HELD.value else "APPROVAL_REQUESTED")
        )
        logs.append(
            record_audit_log(
                db,
                step_name=final_step,
                actor="agent_orchestrator",
                provider_mode="real_inference" if interaction_id else "deterministic",
                status="warning" if order.status != OrderStatus.PENDING_APPROVAL.value else "success",
                summary=f"Order {order.order_id} placed in state '{order.status}' (Total: INR {order.total_amount:,.2f}).",
                order_id=order.order_id,
                message_id=message.id,
                retailer_id=retailer.id,
            )
        )

        message.processing_status = "NEEDS_CLARIFICATION" if order.status == OrderStatus.NEEDS_CLARIFICATION.value else "PROCESSED"
        db.commit()
        db.refresh(order)
        db.refresh(message)
        db.refresh(reply_message)
        db.refresh(guard_log)

        provider_status = {
            "gemini_configured": self.settings.gemini_configured,
            "sie_configured": self.settings.sie_configured,
            "extraction_mode": extract_meta["provider_mode"],
            "extraction_provider": extract_meta["extraction_provider"],
            "matching_mode": "real_inference" if any_real_sie else "local_fallback",
            "guard_provider": guard_log.model_or_provider,
            "extraction_failed": False,
            "inbound_message_id": message.id,
        }
        return order, reply_message, guard_log, logs, provider_status

    def clarify_order(
        self,
        db: Session,
        *,
        order: Order,
        retailer: Retailer,
        clarification_text: str,
        language_hint: str | None = None,
        idempotency_key: str | None = None,
    ) -> tuple[Order | None, Message | None, GuardLog | None, list[AuditLog], dict[str, Any]]:
        """Resume an order awaiting clarification while preserving prior context and unambiguous lines."""
        normalized_clarify = re.sub(r"\s+", " ", clarification_text.strip())
        content_hash = hashlib.sha256(
            f"{retailer.id}|clarify|{order.order_id}|{normalized_clarify}".encode("utf-8")
        ).hexdigest()
        lock_key = f"clarify:{order.order_id}:{idempotency_key or content_hash}"

        with _get_clarify_lock(lock_key):
            # Deduplicate repeated/identical clarification submissions
            existing_msg: Message | None = None
            if idempotency_key:
                existing_msg = (
                    db.query(Message)
                    .filter(
                        Message.order_id == order.order_id,
                        Message.direction == "inbound",
                        Message.idempotency_key == idempotency_key,
                    )
                    .order_by(Message.timestamp.desc())
                    .first()
                )
            if existing_msg is None:
                cutoff = datetime.now(UTC).replace(tzinfo=None) - timedelta(
                    seconds=max(1, int(self.settings.message_dedup_window_seconds))
                )
                existing_msg = (
                    db.query(Message)
                    .filter(
                        Message.order_id == order.order_id,
                        Message.direction == "inbound",
                        Message.content_hash == content_hash,
                        Message.processing_status.in_(["PROCESSED", "NEEDS_CLARIFICATION"]),
                        Message.timestamp >= cutoff,
                    )
                    .order_by(Message.timestamp.desc())
                    .first()
                )

            if existing_msg is not None and existing_msg.processing_status in ("PROCESSED", "NEEDS_CLARIFICATION"):
                reply_msg = (
                    db.query(Message)
                    .filter(Message.order_id == order.order_id, Message.direction == "outbound")
                    .order_by(Message.timestamp.desc())
                    .first()
                )
                guard_log = (
                    db.query(GuardLog)
                    .filter(GuardLog.order_id == order.order_id)
                    .order_by(GuardLog.timestamp.desc())
                    .first()
                )
                act_logs = (
                    db.query(AuditLog)
                    .filter(AuditLog.message_id == existing_msg.id)
                    .order_by(AuditLog.id.asc())
                    .all()
                )
                return order, reply_msg, guard_log, act_logs, {
                    "deduplicated": True,
                    "deduplicated_message_id": existing_msg.id,
                    "inbound_message_id": existing_msg.id,
                    "extraction_failed": False,
                }

            prior_parts: list[str] = []
            unresolved_hints: list[str] = []

            for item in order.items:
                if item.product_id and item.fulfilment_status != "NEEDS_CLARIFICATION":
                    qty = item.requested_quantity
                    unit = item.requested_unit or (item.product.unit if item.product else "unit")
                    name = item.product.name if item.product else item.mentioned_name
                    prior_parts.append(f"{qty} {unit} {name}")
                else:
                    qty = item.requested_quantity
                    unit = item.requested_unit or ""
                    if qty > 0:
                        unresolved_hints.append(f"{qty} {unit}".strip())

            # If retailer answered with just the product/brand choice (e.g. "Fortune Mustard Oil"),
            # bind the unresolved quantity/unit from the previous turn so context isn't lost.
            has_digits = any(ch.isdigit() for ch in clarification_text)
            clarification_clause = clarification_text.strip()
            if not has_digits and len(unresolved_hints) == 1:
                clarification_clause = f"{unresolved_hints[0]} {clarification_clause}".strip()

            combined_raw = ", ".join([*prior_parts, clarification_clause]) if prior_parts else clarification_clause

            if existing_msg is not None and existing_msg.processing_status in ("RETRYABLE_FAILURE", "FAILED"):
                inbound_msg = existing_msg
                inbound_msg.retry_count = (inbound_msg.retry_count or 0) + 1
                inbound_msg.extracted_raw_text = combined_raw
                inbound_msg.processing_status = "RECEIVED"
                inbound_msg.error_message = None
            else:
                inbound_msg = Message(
                    id=_gen_id("MSG"),
                    retailer_id=retailer.id,
                    direction="inbound",
                    input_type="text",
                    original_content=clarification_text.strip(),
                    extracted_raw_text=combined_raw,
                    processing_status="RECEIVED",
                    idempotency_key=idempotency_key,
                    content_hash=content_hash,
                    order_id=order.order_id,
                )
                db.add(inbound_msg)
            db.flush()

            return self.process_message(
                db,
                retailer=retailer,
                message=inbound_msg,
                raw_text=combined_raw,
                language_hint=language_hint or retailer.preferred_language,
                existing_order=order,
            )


class OrderApprovalService:
    """Transactional human-in-the-loop wholesaler approval, rejection, and clarification workflow."""

    def __init__(self, settings: Settings | None = None, sie_client: OrderSaathiSIEClient | None = None) -> None:
        self.settings = settings or get_settings()
        self.sie = sie_client or OrderSaathiSIEClient(self.settings)
        self.guard = OutgoingMessageGuard(self.sie)

    def approve_order(
        self,
        db: Session,
        *,
        order_id: str,
        req: OrderApproveRequest,
    ) -> tuple[Order, Message, GuardLog, ApprovalLog]:
        order = db.get(Order, order_id)
        if order is None:
            raise ValueError(f"Order '{order_id}' not found.")

        # Prevent duplicate approvals and invalid states
        if order.status in {OrderStatus.CONFIRMED.value, OrderStatus.APPROVED.value, OrderStatus.PARTIALLY_FULFILLED.value}:
            raise RuntimeError(f"Duplicate approval prevented: order '{order_id}' is already {order.status}.")
        if order.status == OrderStatus.REJECTED.value:
            raise RuntimeError(f"Cannot approve rejected order '{order_id}'.")
        if order.status == OrderStatus.NEEDS_CLARIFICATION.value:
            raise RuntimeError(f"Order '{order_id}' still needs retailer clarification before approval.")

        retailer = db.get(Retailer, order.retailer_id)
        if retailer is None:
            raise ValueError(f"Retailer '{order.retailer_id}' not found.")

        previous_status = order.status

        # Atomic conditional claim prevents concurrent duplicate approvals and stock race conditions
        claim_res = db.execute(
            update(Order)
            .where(
                Order.order_id == order_id,
                Order.status.in_([OrderStatus.PENDING_APPROVAL.value, OrderStatus.HELD.value, OrderStatus.VALIDATED.value]),
                Order.approval_status != "APPROVED",
            )
            .values(approval_status="PROCESSING")
        )
        if claim_res.rowcount != 1:
            db.rollback()
            raise RuntimeError(f"Duplicate or concurrent approval prevented for order '{order_id}'.")

        # Apply wholesaler approved quantity edits if provided
        edits_map = {e.order_item_id: e.approved_quantity for e in (req.items or [])}

        # Atomic transaction boundary for recheck + stock deduction + confirmation
        try:
            new_total = 0.0
            any_partial = False
            items_snapshot: list[dict[str, Any]] = []
            items_summary: list[str] = []

            for item in order.items:
                if not item.product_id:
                    raise RuntimeError(f"Order item '{item.mentioned_name}' is not linked to a verified SKU.")

                # Row-level re-fetch & pessimistic check
                product = db.get(Product, item.product_id)
                if product is None:
                    raise RuntimeError(f"Product '{item.product_id}' no longer exists.")

                target_qty = edits_map.get(item.id, item.approved_quantity or item.requested_quantity)
                if target_qty < 0:
                    raise RuntimeError("Approved quantity cannot be negative.")

                # 1. Recheck inventory
                inv = check_inventory_for_item(
                    db,
                    product_id=product.id,
                    mentioned_name=item.mentioned_name,
                    requested_quantity=target_qty,
                )
                if target_qty > 0 and inv.allocatable_quantity < target_qty:
                    raise RuntimeError(
                        f"Insufficient stock for {product.sku}: requested {target_qty}, available {inv.available_stock}."
                    )

                # 2. Recheck pricing deterministically
                pricing = calculate_line_pricing(
                    db,
                    retailer_id=retailer.id,
                    product_id=product.id,
                    mentioned_name=item.mentioned_name,
                    billable_quantity=target_qty,
                )

                # 5. Deduct approved stock atomically
                if target_qty > 0:
                    if product.available_stock < target_qty:
                        raise RuntimeError(f"Stock race detected for {product.sku}.")
                    product.available_stock -= target_qty

                item.approved_quantity = target_qty
                item.unit_price = pricing.applied_unit_price
                item.discount_amount = pricing.discount_amount
                item.line_total = pricing.line_total
                if target_qty < item.requested_quantity:
                    any_partial = True
                    item.fulfilment_status = "PARTIAL" if target_qty > 0 else "OUT_OF_STOCK"
                else:
                    item.fulfilment_status = "CONFIRMED"

                new_total = round(new_total + pricing.line_total, 2)
                items_snapshot.append(
                    {
                        "order_item_id": item.id,
                        "product_id": product.id,
                        "sku": product.sku,
                        "requested_quantity": item.requested_quantity,
                        "approved_quantity": target_qty,
                        "unit_price": pricing.applied_unit_price,
                        "line_total": pricing.line_total,
                    }
                )
                if target_qty > 0:
                    items_summary.append(f"{product.name} x {target_qty}")

            if new_total <= 0:
                raise RuntimeError("Cannot approve order with zero billable total.")

            # 3. Recheck credit
            credit = check_retailer_credit(retailer, new_total)
            if not credit.passed:
                raise RuntimeError(credit.reason)

            # Update retailer outstanding balance & order confirmation state
            retailer.outstanding_amount = round(float(retailer.outstanding_amount) + new_total, 2)
            order.total_amount = new_total
            order.approval_status = "APPROVED"
            order.status = OrderStatus.PARTIALLY_FULFILLED.value if any_partial else OrderStatus.CONFIRMED.value
            order.hold_reason = None

            approval_log = ApprovalLog(
                order_id=order.order_id,
                action="APPROVED",
                actor=req.actor,
                notes=req.notes,
                previous_status=previous_status,
                new_status=order.status,
                approved_items_snapshot_json=items_snapshot,
            )
            db.add(approval_log)

            record_audit_log(
                db,
                step_name="ORDER_APPROVED",
                actor=req.actor,
                provider_mode="deterministic",
                status="success",
                summary=(
                    f"Wholesaler {req.actor} approved order {order.order_id} -> {order.status} "
                    f"(INR {new_total:,.2f}). Stock reserved and ledger updated."
                ),
                order_id=order.order_id,
                retailer_id=retailer.id,
                details={"items_snapshot": items_snapshot, "credit_after": retailer.outstanding_amount},
            )

            draft_msg = build_safe_grounded_reply(
                language=retailer.preferred_language,
                order_id=order.order_id,
                order_status=order.status,
                verified_total_amount=new_total,
                items_summary=items_summary,
                clarification_questions=[],
                hold_reason=None,
            )
            guard_eval = self.guard.validate_and_guard(
                draft_message=draft_msg,
                retailer_message="",
                language=retailer.preferred_language,
                order_id=order.order_id,
                order_status=order.status,
                verified_total_amount=new_total,
                items_summary=items_summary,
                clarification_questions=[],
                hold_reason=None,
            )

            guard_log = GuardLog(
                order_id=order.order_id,
                retailer_id=retailer.id,
                generated_message=guard_eval.blocked_draft or guard_eval.final_message,
                guard_verdict=guard_eval.verdict,
                guard_reason=guard_eval.reason,
                model_or_provider=guard_eval.model_or_provider,
                sie_raw_verdict=guard_eval.sie_raw_verdict,
                deterministic_checks_json=guard_eval.deterministic_checks,
            )
            db.add(guard_log)

            reply_msg = Message(
                id=_gen_id("MSG"),
                retailer_id=retailer.id,
                direction="outbound",
                input_type="text",
                original_content=guard_eval.final_message,
                normalized_text=guard_eval.final_message,
                detected_language=retailer.preferred_language,
                processing_status="SENT_GUARDED",
                order_id=order.order_id,
            )
            db.add(reply_msg)

            db.commit()
            db.refresh(order)
            db.refresh(reply_msg)
            db.refresh(guard_log)
            db.refresh(approval_log)
            return order, reply_msg, guard_log, approval_log

        except Exception as exc:
            db.rollback()
            # Record failed validation hold on a clean transaction without deducting stock
            order_fresh = db.get(Order, order_id)
            if order_fresh is not None and order_fresh.status not in {
                OrderStatus.CONFIRMED.value,
                OrderStatus.PARTIALLY_FULFILLED.value,
                OrderStatus.REJECTED.value,
            }:
                order_fresh.status = OrderStatus.HELD.value
                order_fresh.approval_status = "HELD"
                order_fresh.hold_reason = str(exc)
                record_audit_log(
                    db,
                    step_name="APPROVAL_VALIDATION_FAILED",
                    actor=req.actor,
                    provider_mode="deterministic",
                    status="blocked",
                    summary=f"Approval rolled back for {order_id}: {exc}",
                    order_id=order_id,
                    retailer_id=order_fresh.retailer_id,
                )
                db.commit()
            raise RuntimeError(str(exc)) from exc

    def reject_or_hold_order(
        self,
        db: Session,
        *,
        order_id: str,
        req: OrderRejectRequest,
    ) -> tuple[Order, Message, GuardLog, ApprovalLog]:
        order = db.get(Order, order_id)
        if order is None:
            raise ValueError(f"Order '{order_id}' not found.")
        if order.status in {OrderStatus.CONFIRMED.value, OrderStatus.PARTIALLY_FULFILLED.value}:
            raise RuntimeError(f"Cannot reject/hold already confirmed order '{order_id}'.")

        retailer = db.get(Retailer, order.retailer_id)
        if retailer is None:
            raise ValueError(f"Retailer '{order.retailer_id}' not found.")

        previous_status = order.status
        new_status = OrderStatus.HELD.value if req.hold_instead else OrderStatus.REJECTED.value
        order.status = new_status
        order.approval_status = "HELD" if req.hold_instead else "REJECTED"
        order.hold_reason = req.reason

        approval_log = ApprovalLog(
            order_id=order.order_id,
            action="HELD" if req.hold_instead else "REJECTED",
            actor=req.actor,
            notes=req.reason,
            previous_status=previous_status,
            new_status=new_status,
            approved_items_snapshot_json=[],
        )
        db.add(approval_log)

        record_audit_log(
            db,
            step_name="ORDER_HELD" if req.hold_instead else "ORDER_REJECTED",
            actor=req.actor,
            provider_mode="deterministic",
            status="warning" if req.hold_instead else "blocked",
            summary=f"Wholesaler {req.actor} marked order {order.order_id} as {new_status}: {req.reason}",
            order_id=order.order_id,
            retailer_id=retailer.id,
        )

        draft_msg = build_safe_grounded_reply(
            language=retailer.preferred_language,
            order_id=order.order_id,
            order_status=new_status,
            verified_total_amount=order.total_amount,
            items_summary=[],
            clarification_questions=[],
            hold_reason=req.reason,
        )
        guard_eval = self.guard.validate_and_guard(
            draft_message=draft_msg,
            retailer_message="",
            language=retailer.preferred_language,
            order_id=order.order_id,
            order_status=new_status,
            verified_total_amount=order.total_amount,
            items_summary=[],
            clarification_questions=[],
            hold_reason=req.reason,
        )
        guard_log = GuardLog(
            order_id=order.order_id,
            retailer_id=retailer.id,
            generated_message=guard_eval.blocked_draft or guard_eval.final_message,
            guard_verdict=guard_eval.verdict,
            guard_reason=guard_eval.reason,
            model_or_provider=guard_eval.model_or_provider,
            sie_raw_verdict=guard_eval.sie_raw_verdict,
            deterministic_checks_json=guard_eval.deterministic_checks,
        )
        db.add(guard_log)

        reply_msg = Message(
            id=_gen_id("MSG"),
            retailer_id=retailer.id,
            direction="outbound",
            input_type="text",
            original_content=guard_eval.final_message,
            normalized_text=guard_eval.final_message,
            detected_language=retailer.preferred_language,
            processing_status="SENT_GUARDED",
            order_id=order.order_id,
        )
        db.add(reply_msg)

        db.commit()
        db.refresh(order)
        db.refresh(reply_msg)
        db.refresh(guard_log)
        db.refresh(approval_log)
        return order, reply_msg, guard_log, approval_log
