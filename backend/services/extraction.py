from __future__ import annotations

import logging
import re
from typing import Any

from google import genai
from pydantic import ValidationError

from backend.config import Settings, get_settings
from backend.prompts.prompts import EXTRACTION_SYSTEM_PROMPT
from backend.schemas.schemas import ExtractedOrder, ExtractedOrderItem
from backend.services.gemini_client import GeminiCallError, GeminiGateway
from backend.services.sie_client import OrderSaathiSIEClient

logger = logging.getLogger(__name__)

_UNIT_WORDS = (
    "packet",
    "packets",
    "pkt",
    "pkts",
    "box",
    "boxes",
    "carton",
    "cartons",
    "litre",
    "litres",
    "liter",
    "liters",
    "kg",
    "bag",
    "bags",
    "sack",
    "sacks",
    "jar",
    "jars",
    "tin",
    "tins",
)

_AMBIGUOUS_PHRASES = (
    "woh wala",
    "wo wala",
    "oi ta",
    "oi tel",
    "that oil",
    "same oil",
    "usual",
    "[unreadable",
)

_DELIVERY_PATTERNS = [
    (re.compile(r"\b(\d{4}-\d{2}-\d{2})\b"), None),
    (re.compile(r"\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b"), None),
    (re.compile(r"\b(tomorrow|kal|aaj|today|parso|next monday)\b", re.IGNORECASE), None),
]


class OrderExtractionService:
    """Structured order extraction using Gemini (Interactions API) + SIE Extract + bounded Pydantic retry."""

    def __init__(
        self,
        settings: Settings | None = None,
        sie_client: OrderSaathiSIEClient | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.sie = sie_client or OrderSaathiSIEClient(self.settings)

    def _gemini_extract(
        self,
        *,
        retailer_id: str,
        normalized_text: str,
        original_text: str,
        detected_language: str,
        sie_entities: list[dict[str, Any]],
        max_retries: int = 2,
    ) -> tuple[ExtractedOrder | None, dict[str, Any] | None]:
        if not self.settings.gemini_configured:
            return None, {"message": "GEMINI_API_KEY is not configured.", "retryable": False}

        gateway = GeminiGateway(self.settings)
        schema = ExtractedOrder.model_json_schema()

        sie_hint = ""
        if sie_entities:
            sie_hint = f"\nAdditional NER spans from SIE Extract: {sie_entities}"

        prompt = (
            f"Retailer ID: {retailer_id}\n"
            f"Detected Language: {detected_language}\n"
            f"Original Message: {original_text}\n"
            f"Normalized Message: {normalized_text}\n"
            f"{sie_hint}\n"
            "Extract the structured order JSON strictly matching the schema. "
            "Never invent missing quantities, never guess ambiguous brands like 'woh wala tel', "
            "and preserve pack-size clues like '12 wala box'."
        )

        last_err_info: dict[str, Any] | None = None
        for attempt in range(max_retries + 1):
            try:
                user_prompt = prompt if attempt == 0 else (
                    f"{prompt}\n\nPrevious output failed validation ({last_err_info['message'] if last_err_info else ''}). "
                    "Return ONLY valid JSON conforming strictly to the schema."
                )
                interaction, used_model = gateway.create_interaction_with_fallback(
                    client_cls=genai.Client,
                    model=self.settings.gemini_model,
                    system_instruction=EXTRACTION_SYSTEM_PROMPT,
                    input=user_prompt,
                    generation_config={"thinking_level": "low", "max_output_tokens": 4096},
                    response_format={
                        "type": "text",
                        "mime_type": "application/json",
                        "schema": schema,
                    },
                    store=False,
                )
                raw_json = (interaction.output_text or "").strip()
                parsed = ExtractedOrder.model_validate_json(raw_json)
                parsed.retailer_id = retailer_id
                parsed.language = detected_language if detected_language in {"bn", "hi", "en"} else parsed.language
                parsed.extraction_provider = f"gemini:{used_model}"
                return self._apply_post_extraction_guards(parsed, original_text), None
            except GeminiCallError as exc:
                # Transport / 429 / quota / timeout errors were already bounded-retried in GeminiGateway.
                # Never multiply rate-limited API calls inside the schema-repair loop.
                logger.warning("Gemini extraction API call failed: %s", exc)
                return None, {
                    "message": str(exc),
                    "retryable": exc.retryable,
                    "status_code": exc.status_code,
                    "error_code": exc.error_code,
                    "retry_after_seconds": exc.retry_after_seconds,
                    "quota_type": exc.quota_type,
                }
            except (ValidationError, ValueError) as exc:
                last_err_info = {"message": str(exc), "retryable": False}
                logger.warning("Gemini extraction schema validation attempt %d failed: %s", attempt + 1, exc)
            except Exception as exc:
                last_err_info = {"message": str(exc), "retryable": False}
                logger.warning("Gemini extraction unexpected error attempt %d: %s", attempt + 1, exc)
                break

        return None, last_err_info

    def _local_rule_extract(
        self,
        *,
        retailer_id: str,
        normalized_text: str,
        original_text: str,
        detected_language: str,
    ) -> ExtractedOrder:
        """Deterministic rule-based extraction fallback ONLY when Gemini API credentials are unavailable."""
        lang = detected_language if detected_language in {"bn", "hi", "en"} else "en"
        text = normalized_text.strip()

        # Check delivery date hint
        delivery_date: str | None = None
        for pat, _ in _DELIVERY_PATTERNS:
            m = pat.search(text)
            if m:
                delivery_date = m.group(1)
                break

        # Remove polite greeting/closing boilerplate without stripping product qualifiers
        cleaned = re.sub(
            r"^\s*(?:dada|didi|bhai|bhaiya|hello|hi|sir|please|plz|kindly|send|bhejo|pathao)\b[,:\s]*",
            "",
            text,
            flags=re.IGNORECASE,
        )
        cleaned = re.sub(
            r"\b(?:pathaben|pathao|bhejna|bhej dena|bhejo|chahiye|dena|dijiye|please|plz|send)\b\.?",
            "",
            cleaned,
            flags=re.IGNORECASE,
        )

        # Filter out PO metadata/header/footer lines BEFORE splitting clauses on commas
        po_meta_re = re.compile(
            r"^(?:purchase order|po\s*no|po\s*number|date|retailer|preferred language|bill to|ship to|credit|total|subtotal|gst|thank|delivery|requested order|note)\b",
            flags=re.IGNORECASE,
        )
        candidate_lines = [
            ln.strip(" .,-:;")
            for ln in cleaned.splitlines()
            if ln.strip(" .,-:;") and not po_meta_re.match(ln.strip(" .,-:;"))
        ]
        clauses: list[str] = []
        for ln in candidate_lines:
            for c in re.split(r"[,;]+|\s+\b(?:ar|aar|aur|and)\b\s+", ln, flags=re.IGNORECASE):
                c_clean = c.strip(" .,-:;")
                if c_clean and not po_meta_re.match(c_clean):
                    clauses.append(c_clean)

        items: list[ExtractedOrderItem] = []
        clarification_reasons: list[str] = []

        unit_group = "|".join(_UNIT_WORDS)

        for clause in clauses:
            # Skip pure header/footer/delivery lines (e.g. from PO PDFs)
            if re.match(
                r"^(?:purchase order|po\s*no|po\s*number|date|retailer|preferred language|bill to|ship to|credit|total|subtotal|gst|thank|delivery|requested order|note:)\b",
                clause,
                flags=re.IGNORECASE,
            ):
                continue

            qty: int | None = None
            unit: str | None = None
            mentioned = clause
            pack_size: str | None = None
            is_ambig = False
            ambig_reason: str | None = None

            if "[unreadable" in clause.lower() or "??" in clause:
                is_ambig = True
                ambig_reason = f"Unreadable handwritten item segment: '{clause}'"
                clarification_reasons.append(ambig_reason)

            # Check explicit pack size cue like "12 wala box" or "70g x 12" or "5kg"
            pack_match = re.search(r"(\d+\s*(?:g|kg|ml|l)\s*(?:x|\*)\s*\d+|\b\d+\s*wala\b|\b\d+(?:g|kg|ml|l)\b)", clause, re.IGNORECASE)
            if pack_match:
                pack_size = pack_match.group(1).strip()

            # Pattern 1: "<qty> <unit> <product>" (e.g. "10 packet Maggi", "5 litre tel")
            p1 = re.match(
                rf"^(\d+)\s+({unit_group})\s+(?:of\s+)?(.+)$",
                clause,
                flags=re.IGNORECASE,
            )
            # Pattern 2: "<product> <qty> <unit>" or "<product> x <qty>"
            p2 = re.search(
                rf"\b(?:ke\s+|ka\s+|of\s+|x\s*)?(\d+)\s+({unit_group})\s*$",
                clause,
                flags=re.IGNORECASE,
            )
            # Pattern 3: "<product> <qty>" or "<product> - <qty>" (must NOT eat trailing 'x' of 'box')
            p3 = re.match(
                r"^(.+?)(?:\s+[-:|x×]|\s+[-:|]?)\s*(\d+)\s*$",
                clause,
                flags=re.IGNORECASE,
            )
            # Pattern 4: "<qty> <product>" without explicit unit
            p4 = re.match(r"^(\d+)\s+(.+)$", clause)

            if p1:
                qty = int(p1.group(1))
                unit = p1.group(2).lower()
                mentioned = p1.group(3).strip()
            elif p2:
                qty = int(p2.group(1))
                unit = p2.group(2).lower()
                mentioned = clause[: p2.start()].strip(" -:,x×")
            elif p3 and not re.search(r"\b\d+(?:g|kg|ml|l)\s*$", clause, re.IGNORECASE):
                qty = int(p3.group(2))
                mentioned = p3.group(1).strip(" -:,")
                # Check if unit is embedded inside mentioned (e.g. "Maggi 12 wala box")
                u_in = re.search(rf"\b({unit_group})\b", mentioned, flags=re.IGNORECASE)
                if u_in:
                    unit = u_in.group(1).lower()
            elif p4:
                qty = int(p4.group(1))
                mentioned = p4.group(2).strip()
                u_in = re.search(rf"\b({unit_group})\b", mentioned, flags=re.IGNORECASE)
                if u_in:
                    unit = u_in.group(1).lower()
            else:
                u_in = re.search(rf"\b({unit_group})\b", clause, flags=re.IGNORECASE)
                if u_in:
                    unit = u_in.group(1).lower()
                if not is_ambig:
                    is_ambig = True
                    ambig_reason = f"Quantity missing or unclear for '{clause}'"
                    clarification_reasons.append(ambig_reason)

            # Normalize singular unit
            if unit:
                unit = unit.rstrip("s") if unit in {"packets", "cartons", "litres", "liters", "bags", "sacks", "jars", "tins"} else ("box" if unit == "boxes" else unit)

            # Check vague brand/product phrasing like "woh wala tel"
            lowered_clause = clause.lower()
            if any(phrase in lowered_clause for phrase in _AMBIGUOUS_PHRASES):
                is_ambig = True
                if not ambig_reason:
                    ambig_reason = f"Ambiguous product reference in '{clause}' (brand/variant unspecified)."
                    clarification_reasons.append(ambig_reason)

            # Clean mentioned name of dangling prepositions like "ke", "ka"
            mentioned = re.sub(r"\b(?:ke|ka|ki|of)\s*$", "", mentioned, flags=re.IGNORECASE).strip()
            if not mentioned:
                mentioned = clause

            # Infer brand if explicitly present
            brand = None
            for b in ("Maggi", "Fortune", "Saffola", "Tata", "Aashirvaad", "Parle", "Britannia", "Haldiram", "Top Ramen"):
                if b.lower() in mentioned.lower():
                    brand = b
                    break

            items.append(
                ExtractedOrderItem(
                    mentioned_name=mentioned,
                    quantity=qty,
                    unit=unit,
                    brand=brand,
                    pack_size=pack_size,
                    is_ambiguous=is_ambig,
                    ambiguity_reason=ambig_reason,
                )
            )

        extracted = ExtractedOrder(
            retailer_id=retailer_id,
            language=lang,  # type: ignore[arg-type]
            items=items,
            delivery_date=delivery_date,
            special_instructions=None,
            requires_clarification=bool(clarification_reasons) or len(items) == 0,
            clarification_reasons=clarification_reasons or (["No order items could be identified."] if not items else []),
            extraction_provider="local_rule_fallback",
        )
        return self._apply_post_extraction_guards(extracted, original_text)

    def _apply_post_extraction_guards(self, order: ExtractedOrder, original_text: str) -> ExtractedOrder:
        reasons = list(order.clarification_reasons)
        for item in order.items:
            lowered = f"{item.mentioned_name} {original_text}".lower()
            if "[unreadable" in item.mentioned_name.lower() or "[unreadable" in original_text.lower():
                if "[unreadable" in item.mentioned_name.lower():
                    item.is_ambiguous = True
                    msg = f"Unreadable handwritten text detected in '{item.mentioned_name}'."
                    item.ambiguity_reason = item.ambiguity_reason or msg
                    if msg not in reasons:
                        reasons.append(msg)
            if item.quantity is None:
                item.is_ambiguous = True
                msg = f"Quantity missing for '{item.mentioned_name}'."
                item.ambiguity_reason = item.ambiguity_reason or msg
                if msg not in reasons:
                    reasons.append(msg)
            if any(p in lowered for p in ("woh wala", "wo wala", "oi ta", "oi tel", "that oil", "same oil")):
                if any(tok in item.mentioned_name.lower() for tok in ("tel", "oil", "woh", "oi")):
                    item.is_ambiguous = True
                    msg = f"Unspecified oil brand/variant in '{item.mentioned_name}'."
                    item.ambiguity_reason = item.ambiguity_reason or msg
                    if msg not in reasons:
                        reasons.append(msg)

        if not order.items and "No order items could be identified." not in reasons:
            reasons.append("No order items could be identified.")

        order.clarification_reasons = reasons
        order.requires_clarification = order.requires_clarification or bool(reasons) or any(i.is_ambiguous for i in order.items)
        return order

    def extract_order(
        self,
        *,
        retailer_id: str,
        normalized_text: str,
        original_text: str,
        detected_language: str,
        use_sie_ner: bool = True,
    ) -> tuple[ExtractedOrder | None, dict[str, Any]]:
        """Run SIE Extract (if configured) + Gemini structured extraction with Pydantic validation & bounded retries."""
        sie_entities: list[dict[str, Any]] = []
        sie_used = False
        if use_sie_ner and self.sie.is_configured:
            sie_res = self.sie.extract_entities(normalized_text)
            if sie_res["ok"]:
                sie_entities = sie_res["entities"]
                sie_used = True

        if self.settings.gemini_configured:
            gemini_order, gemini_err = self._gemini_extract(
                retailer_id=retailer_id,
                normalized_text=normalized_text,
                original_text=original_text,
                detected_language=detected_language,
                sie_entities=sie_entities,
            )
            if gemini_order is not None:
                meta = {
                    "provider_mode": "real_inference",
                    "extraction_provider": gemini_order.extraction_provider,
                    "sie_extract_used": sie_used,
                    "sie_entities": sie_entities,
                    "fallback_reason": None,
                    "gemini_failed": False,
                    "retryable": False,
                }
                return gemini_order, meta

            err_info = gemini_err or {"message": "Gemini extraction failed.", "retryable": False}
            meta = {
                "provider_mode": "error",
                "extraction_provider": f"gemini:{self.settings.gemini_model}",
                "sie_extract_used": sie_used,
                "sie_entities": sie_entities,
                "fallback_reason": err_info.get("message"),
                "gemini_failed": True,
                "retryable": bool(err_info.get("retryable", False)),
                "status_code": err_info.get("status_code"),
                "error_code": err_info.get("error_code"),
                "retry_after_seconds": err_info.get("retry_after_seconds"),
                "quota_type": err_info.get("quota_type"),
            }
            return None, meta

        fallback_order = self._local_rule_extract(
            retailer_id=retailer_id,
            normalized_text=normalized_text,
            original_text=original_text,
            detected_language=detected_language,
        )
        meta = {
            "provider_mode": "local_fallback",
            "extraction_provider": fallback_order.extraction_provider,
            "sie_extract_used": sie_used,
            "sie_entities": sie_entities,
            "fallback_reason": "GEMINI_API_KEY is not configured.",
            "gemini_failed": False,
            "retryable": False,
        }
        return fallback_order, meta
