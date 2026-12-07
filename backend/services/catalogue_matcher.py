from __future__ import annotations

import json
import math
import re
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from backend.config import Settings, get_settings
from backend.models.models import Product
from backend.schemas.schemas import CatalogueCandidate, CatalogueMatchResult
from backend.services.sie_client import OrderSaathiSIEClient

VAGUE_MARKERS = {
    "woh",
    "wo",
    "wala",
    "oi",
    "oita",
    "that",
    "same",
    "usual",
    "regular",
    "any",
    "kuch",
    "kono",
}

UNIT_EQUIVALENTS: dict[str, set[str]] = {
    "packet": {"packet", "pkt", "pack", "pouch"},
    "box": {"box", "bx", "dabba", "peti"},
    "carton": {"carton", "ctn", "case", "master"},
    "litre": {"litre", "liter", "ltr", "l"},
    "bag": {"bag", "basta"},
    "sack": {"sack", "bora", "basta"},
    "jar": {"jar", "tin", "can"},
}


def _normalize_tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9\u0980-\u09FF\u0900-\u097F]+", text.lower())


def _canonical_unit(unit: str | None) -> str | None:
    if not unit:
        return None
    u = unit.strip().lower()
    for canonical, variants in UNIT_EQUIVALENTS.items():
        if u in variants:
            return canonical
    return u


def _extract_numeric_tokens(text: str) -> set[str]:
    return set(re.findall(r"\b\d+(?:\.\d+)?\b", text.lower()))


def build_product_embedding_text(product: Product) -> str:
    alias_text = ", ".join(a.alias for a in product.aliases)
    parts = [
        f"Product: {product.name}",
        f"SKU: {product.sku}",
        f"Brand: {product.brand}",
        f"Category: {product.category}",
        f"Pack size: {product.pack_size}",
        f"Unit: {product.unit} ({product.units_per_box} per unit)",
    ]
    if product.variant:
        parts.append(f"Variant: {product.variant}")
    if alias_text:
        parts.append(f"Known retailer aliases: {alias_text}")
    return " | ".join(parts)


def _cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return max(0.0, min(1.0, dot / (norm_a * norm_b)))


def _char_trigrams(text: str) -> dict[str, float]:
    s = f"  {text.lower().strip()}  "
    counts: dict[str, float] = {}
    for i in range(max(0, len(s) - 2)):
        tri = s[i : i + 3]
        counts[tri] = counts.get(tri, 0.0) + 1.0
    norm = math.sqrt(sum(v * v for v in counts.values())) or 1.0
    return {k: v / norm for k, v in counts.items()}


def _trigram_cosine(a: dict[str, float], b: dict[str, float]) -> float:
    if not a or not b:
        return 0.0
    return sum(v * b.get(k, 0.0) for k, v in a.items())


def _attribute_validation_adjustment(
    query: str,
    product: Product,
    unit_hint: str | None,
    brand_hint: str | None,
    pack_size_hint: str | None,
    known_brand_tokens: set[str],
) -> tuple[float, list[str], bool]:
    """Deterministically verify brand, variant, pack size, and unit alignment.

    Returns (score_delta, reasons, exact_attributes_verified).
    """
    q_lower = query.lower()
    q_tokens = set(_normalize_tokens(query))
    reasons: list[str] = []
    delta = 0.0
    unit_ok = True
    pack_ok = True
    brand_ok = True

    canonical_hint_unit = _canonical_unit(unit_hint)
    canonical_prod_unit = _canonical_unit(product.unit)
    if canonical_hint_unit:
        if canonical_hint_unit == canonical_prod_unit:
            delta += 0.14
            reasons.append(f"unit '{product.unit}' matches requested '{unit_hint}'")
        else:
            delta -= 0.25
            unit_ok = False
            reasons.append(f"unit mismatch (requested '{unit_hint}', SKU unit '{product.unit}')")

    # Pack-size / count validation (e.g. "12" in "Maggi 12 wala box" vs "70g x 48")
    q_nums = _extract_numeric_tokens(f"{query} {pack_size_hint or ''}")
    prod_nums = _extract_numeric_tokens(f"{product.pack_size} {product.units_per_box}")
    if q_nums:
        overlap_nums = q_nums & prod_nums
        if overlap_nums:
            delta += 0.12
            reasons.append(f"pack/size cue {sorted(overlap_nums)} verified against '{product.pack_size}'")
        else:
            # Penalize conflicting box counts like 12 vs 48
            if product.units_per_box > 1 and str(product.units_per_box) not in q_nums:
                delta -= 0.18
                pack_ok = False
                reasons.append(f"pack count cue {sorted(q_nums)} does not match '{product.pack_size}'")

    # Brand validation (explicit hint OR explicit brand token present in query)
    prod_brand_tokens = set(_normalize_tokens(product.brand))
    query_brand_cues = q_tokens & known_brand_tokens
    if brand_hint:
        hint_brand_tokens = set(_normalize_tokens(brand_hint))
        if hint_brand_tokens & prod_brand_tokens:
            delta += 0.10
            reasons.append(f"brand '{product.brand}' verified")
        else:
            delta -= 0.25
            brand_ok = False
            reasons.append(f"brand mismatch (requested '{brand_hint}', SKU brand '{product.brand}')")
    elif query_brand_cues:
        if prod_brand_tokens & query_brand_cues:
            delta += 0.10
            reasons.append(f"brand token '{product.brand}' verified in query")
        else:
            delta -= 0.28
            brand_ok = False
            reasons.append(f"brand conflict (query names {sorted(query_brand_cues)}, SKU is '{product.brand}')")

    # Exact alias boost
    for alias_obj in product.aliases:
        alias_low = alias_obj.alias.lower().strip()
        if alias_low == q_lower.strip():
            delta += 0.18
            reasons.append(f"exact alias match '{alias_obj.alias}'")
            break
        if len(alias_low) >= 3 and alias_low in q_lower:
            delta += 0.08
            reasons.append(f"alias cue '{alias_obj.alias}' matched")
            break

    return delta, reasons, (unit_ok and pack_ok and brand_ok)


def _has_vague_reference(query: str, is_ambiguous_flag: bool) -> bool:
    if is_ambiguous_flag:
        return True
    tokens = set(_normalize_tokens(query))
    # "Maggi 12 wala box" uses "wala" with an explicit product & number ("Maggi", "12"), which is specific.
    # "woh wala tel" uses "woh" / "oi" / "that" / "same" / "usual" without brand/pack specifics!
    if tokens & {"woh", "wo", "oi", "oita", "that", "same", "usual", "regular", "any"}:
        return True
    return False


class CatalogueMatcherService:
    """Two-stage intelligent product matching pipeline using SIE Encode + SIE Score + deterministic validation."""

    def __init__(
        self,
        sie_client: OrderSaathiSIEClient | None = None,
        settings: Settings | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.sie = sie_client or OrderSaathiSIEClient(self.settings)

    def ensure_catalogue_embeddings(self, db: Session, products: list[Product]) -> dict[str, Any]:
        """Generate and persist SIE Encode embeddings only for products missing/stale embeddings."""
        if not self.sie.is_configured:
            return {"status": "unavailable", "encoded_count": 0, "reused_count": len(products)}

        target_model = self.settings.sie_encode_model
        to_encode: list[Product] = []
        reused = 0
        for p in products:
            if p.embedding_json and p.embedding_model == target_model:
                reused += 1
            else:
                to_encode.append(p)

        if not to_encode:
            return {"status": "ok", "encoded_count": 0, "reused_count": reused, "model": target_model}

        texts = [build_product_embedding_text(p) for p in to_encode]
        resp = self.sie.encode_texts(texts, is_query=False, model=target_model)
        if not resp["ok"]:
            return {
                "status": "unavailable",
                "encoded_count": 0,
                "reused_count": reused,
                "error": resp.get("error"),
            }

        now = datetime.now(UTC)
        for prod, vec in zip(to_encode, resp["vectors"]):
            prod.embedding_json = json.dumps(vec)
            prod.embedding_model = resp["model"]
            prod.embedding_updated_at = now
        db.commit()
        return {
            "status": "ok",
            "encoded_count": len(to_encode),
            "reused_count": reused,
            "model": resp["model"],
        }

    def match_query(
        self,
        db: Session,
        *,
        mentioned_name: str,
        unit_hint: str | None = None,
        brand_hint: str | None = None,
        pack_size_hint: str | None = None,
        is_ambiguous_hint: bool = False,
        top_k: int = 5,
    ) -> CatalogueMatchResult:
        products = db.query(Product).all()
        if not products:
            return CatalogueMatchResult(
                mentioned_name=mentioned_name,
                suggested_product=None,
                sku=None,
                confidence_score=0.0,
                decision="UNMATCHED",
                matching_method="empty_catalogue",
                provider_mode="local_fallback",
                explanation="Product catalogue is empty.",
                alternatives=[],
            )

        rich_query = " ".join(
            part for part in [brand_hint or "", mentioned_name, pack_size_hint or "", unit_hint or ""] if part
        ).strip()
        vague_ref = _has_vague_reference(rich_query, is_ambiguous_hint)

        # Try Stage 1 + Stage 2 via real Superlinked SIE when configured
        used_sie_encode = False
        used_sie_score = False
        stage1_scores: dict[str, float] = {}
        rerank_scores: dict[str, float] = {}
        sie_notes: list[str] = []
        sie_failure_note: str | None = None

        if self.sie.is_configured:
            emb_sync = self.ensure_catalogue_embeddings(db, products)
            if emb_sync["status"] == "ok":
                q_emb_resp = self.sie.encode_texts([rich_query], is_query=True)
                if q_emb_resp["ok"] and q_emb_resp["vectors"]:
                    used_sie_encode = True
                    q_vec = q_emb_resp["vectors"][0]
                    for p in products:
                        if p.embedding_json:
                            p_vec = json.loads(p.embedding_json)
                            stage1_scores[p.id] = _cosine_similarity(q_vec, p_vec)
                        else:
                            stage1_scores[p.id] = 0.0
                    # Top candidates from Stage 1 retrieval
                    sorted_stage1 = sorted(products, key=lambda p: stage1_scores.get(p.id, 0.0), reverse=True)[
                        : max(top_k + 2, 6)
                    ]
                    score_items = [{"id": p.id, "text": build_product_embedding_text(p)} for p in sorted_stage1]
                    rerank_resp = self.sie.score_candidates(rich_query, score_items)
                    if rerank_resp["ok"]:
                        used_sie_score = True
                        for s in rerank_resp["scores"]:
                            rerank_scores[s["item_id"]] = float(s["normalized_score"])
                        sie_notes.append(
                            f"Stage 1: SIE Encode ({q_emb_resp['model']}) | Stage 2: SIE Score ({rerank_resp['model']})"
                        )
                    else:
                        # Preserve Stage 1 SIE Encode semantic scores rather than reverting to local trigrams
                        for p in products:
                            rerank_scores[p.id] = stage1_scores.get(p.id, 0.0)
                        sie_notes.append(
                            f"Stage 1: SIE Encode ({q_emb_resp['model']}) | Stage 2 unavailable ({rerank_resp.get('error') or 'SIE Score failed'})"
                        )
                else:
                    sie_failure_note = str(q_emb_resp.get("error") or "SIE query encoding failed")
            else:
                sie_failure_note = str(emb_sync.get("error") or "SIE catalogue encoding failed")

        # Documented Local Fallback only when SIE Stage 1 Encode is unconfigured or unavailable
        if not used_sie_encode:
            q_tri = _char_trigrams(rich_query)
            q_toks = set(_normalize_tokens(rich_query))
            mentioned_low = mentioned_name.lower().strip()
            for p in products:
                prod_text = build_product_embedding_text(p)
                p_tri = _char_trigrams(prod_text)
                tri_sim = _trigram_cosine(q_tri, p_tri)

                name_brand_toks = set(_normalize_tokens(f"{p.name} {p.brand} {p.variant or ''} {p.pack_size}"))
                alias_best = 0.0
                exact_alias = False
                for a in p.aliases:
                    a_low = a.alias.lower().strip()
                    a_toks = set(_normalize_tokens(a.alias))
                    if a_toks:
                        jacc = len(q_toks & a_toks) / len(q_toks | a_toks)
                        alias_best = max(alias_best, jacc)
                    if a_low == mentioned_low:
                        alias_best = 1.0
                        exact_alias = True
                name_jacc = len(q_toks & name_brand_toks) / max(1, len(q_toks))
                semantic_lexical = max(alias_best, name_jacc) if exact_alias else (0.55 * alias_best + 0.45 * name_jacc)
                lexical_stage1 = min(1.0, 0.78 * semantic_lexical + 0.22 * tri_sim)
                stage1_scores[p.id] = round(lexical_stage1, 4)
                rerank_scores[p.id] = round(min(1.0, 0.80 * semantic_lexical + 0.20 * tri_sim), 4)

        known_brand_tokens: set[str] = set()
        for p in products:
            known_brand_tokens.update(_normalize_tokens(p.brand))
        # Exclude generic/common words that appear inside multi-word brands if any
        known_brand_tokens -= {"gold", "curry", "tea", "salt", "oil", "ramen"}

        # Combine inference score + deterministic attribute validation
        candidates: list[CatalogueCandidate] = []
        attr_verified_map: dict[str, bool] = {}

        for p in products:
            s1 = stage1_scores.get(p.id, 0.0)
            s2 = rerank_scores.get(p.id, s1)
            base_score = 0.30 * s1 + 0.70 * s2
            delta, attr_reasons, attr_ok = _attribute_validation_adjustment(
                rich_query,
                p,
                unit_hint=unit_hint,
                brand_hint=brand_hint,
                pack_size_hint=pack_size_hint,
                known_brand_tokens=known_brand_tokens,
            )
            final_conf = max(0.0, min(0.99, round(base_score + delta, 4)))
            attr_verified_map[p.id] = attr_ok

            if used_sie_encode:
                explanation_parts = sie_notes[:]
            elif self.sie.is_configured:
                explanation_parts = [f"Local lexical + trigram fallback (SIE error: {sie_failure_note or 'unavailable'})"]
            else:
                explanation_parts = ["Local lexical + trigram fallback (SIE unconfigured)"]
            if attr_reasons:
                explanation_parts.extend(attr_reasons)

            candidates.append(
                CatalogueCandidate(
                    product_id=p.id,
                    sku=p.sku,
                    name=p.name,
                    brand=p.brand,
                    pack_size=p.pack_size,
                    unit=p.unit,
                    units_per_box=p.units_per_box,
                    selling_price=p.selling_price,
                    available_stock=p.available_stock,
                    stage1_similarity=round(s1, 4),
                    rerank_score=round(s2, 4),
                    final_confidence=final_conf,
                    match_explanation="; ".join(explanation_parts),
                )
            )

        candidates.sort(key=lambda c: c.final_confidence, reverse=True)
        top_candidates = candidates[:top_k]
        best = top_candidates[0] if top_candidates else None
        second = top_candidates[1] if len(top_candidates) > 1 else None

        if used_sie_encode and used_sie_score:
            matching_method = "sie_encode_score"
            provider_mode = "real_inference"
        elif used_sie_encode:
            matching_method = "sie_encode_only"
            provider_mode = "real_inference"
        else:
            matching_method = "fallback_local_lexical"
            provider_mode = "local_fallback"

        if best is None or best.final_confidence < self.settings.match_confirm_threshold:
            return CatalogueMatchResult(
                mentioned_name=mentioned_name,
                suggested_product=best,
                sku=best.sku if best else None,
                confidence_score=best.final_confidence if best else 0.0,
                decision="UNMATCHED",
                matching_method=matching_method,
                provider_mode=provider_mode,
                explanation=(
                    f"Top candidate score ({best.final_confidence:.2f}) is below confirmation threshold "
                    f"({self.settings.match_confirm_threshold:.2f}). Clarification required."
                    if best
                    else "No candidate products found."
                ),
                alternatives=top_candidates,
            )

        # Enforce vague reference and multi-brand tie safety: NEVER auto-select ambiguous references
        close_brand_tie = (
            second is not None
            and abs(best.final_confidence - second.final_confidence) < 0.08
            and best.brand.lower() != second.brand.lower()
        )
        close_variant_tie = (
            second is not None
            and abs(best.final_confidence - second.final_confidence) < 0.06
            and best.sku != second.sku
        )

        if vague_ref or close_brand_tie or close_variant_tie:
            capped_conf = min(best.final_confidence, 0.82)
            best = best.model_copy(update={"final_confidence": round(capped_conf, 4)})
            top_candidates[0] = best
            reason = (
                "Vague/unspecified product reference detected (e.g. 'woh wala' / 'that one'); will not guess brand/SKU."
                if vague_ref
                else f"Multiple close candidates ({best.name} vs {second.name if second else ''}) within ambiguity margin."
            )
            return CatalogueMatchResult(
                mentioned_name=mentioned_name,
                suggested_product=best,
                sku=best.sku,
                confidence_score=best.final_confidence,
                decision="NEEDS_CONFIRMATION",
                matching_method=matching_method,
                provider_mode=provider_mode,
                explanation=reason,
                alternatives=top_candidates,
            )

        # High confidence auto-select ONLY after brand, variant, pack size and unit validation pass
        if (
            best.final_confidence >= self.settings.match_auto_select_threshold
            and attr_verified_map.get(best.product_id, False)
        ):
            return CatalogueMatchResult(
                mentioned_name=mentioned_name,
                suggested_product=best,
                sku=best.sku,
                confidence_score=best.final_confidence,
                decision="AUTO_MATCHED",
                matching_method=matching_method,
                provider_mode=provider_mode,
                explanation=best.match_explanation,
                alternatives=top_candidates,
            )

        return CatalogueMatchResult(
            mentioned_name=mentioned_name,
            suggested_product=best,
            sku=best.sku,
            confidence_score=best.final_confidence,
            decision="NEEDS_CONFIRMATION",
            matching_method=matching_method,
            provider_mode=provider_mode,
            explanation=(
                f"Confidence {best.final_confidence:.2f} in confirmation band "
                f"({self.settings.match_confirm_threshold:.2f}–{self.settings.match_auto_select_threshold:.2f}) "
                "or attribute validation requires retailer confirmation."
            ),
            alternatives=top_candidates,
        )
