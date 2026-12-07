from __future__ import annotations

import pytest

from backend.schemas.schemas import OrderStatus
from backend.services.catalogue_matcher import CatalogueMatcherService
from backend.services.guard import OutgoingMessageGuard
from backend.services.sie_client import OrderSaathiSIEClient


class FakeSIEClient(OrderSaathiSIEClient):
    """Test double implementing SIE encode/score contract to verify two-stage matching and embedding reuse."""

    def __init__(self) -> None:
        super().__init__()
        self.encode_calls = 0
        self.score_calls = 0

    @property
    def is_configured(self) -> bool:
        return True

    def encode_texts(self, texts: list[str], *, is_query: bool = False, model: str | None = None):
        self.encode_calls += 1
        vecs = []
        for t in texts:
            tl = t.lower()
            v = [
                1.0 if "maggi" in tl else 0.0,
                1.0 if "12" in tl else 0.0,
                1.0 if "48" in tl else 0.0,
                1.0 if ("tel" in tl or "oil" in tl) else 0.0,
                1.0 if "salt" in tl or "nun" in tl else 0.0,
            ]
            vecs.append(v)
        return {"ok": True, "provider": "sie", "model": "BAAI/bge-m3", "vectors": vecs, "error": None}

    def score_candidates(self, query: str, candidates: list[dict[str, str]], *, model: str | None = None):
        self.score_calls += 1
        scores = []
        ql = query.lower()
        for idx, c in enumerate(candidates):
            tl = c["text"].lower()
            sc = 0.45
            if "maggi" in ql and "maggi" in tl:
                sc += 0.35
            if "12" in ql and "70g x 12" in tl:
                sc += 0.18
            if ("tel" in ql or "oil" in ql) and "edible oil" in tl:
                sc += 0.40
            scores.append({"item_id": c["id"], "raw_score": sc, "normalized_score": min(0.99, sc), "rank": idx})
        scores.sort(key=lambda s: s["normalized_score"], reverse=True)
        for rank, s in enumerate(scores):
            s["rank"] = rank
        return {"ok": True, "provider": "sie", "model": "BAAI/bge-reranker-v2-m3", "scores": scores, "error": None}

    def check_guard_support(self):
        return False, None, "FakeSIEClient guard disabled for deterministic guard test."


def test_sie_two_stage_matching_and_embedding_reuse(isolated_env):
    Session = isolated_env["session_factory"]
    db = Session()
    try:
        fake_sie = FakeSIEClient()
        matcher = CatalogueMatcherService(sie_client=fake_sie)

        # First call encodes all 18 products once + query once
        res1 = matcher.match_query(db, mentioned_name="Maggi 12 wala box", unit_hint="box", pack_size_hint="12")
        assert res1.provider_mode == "real_inference"
        assert res1.matching_method == "sie_encode_score"
        assert res1.sku == "MAGGI-70G-BOX12"
        assert res1.decision == "AUTO_MATCHED"
        assert res1.confidence_score >= 0.90
        assert fake_sie.encode_calls == 2
        assert fake_sie.score_calls == 1

        # Second call MUST reuse persisted product embeddings (only 1 encode call for the new query!)
        res2 = matcher.match_query(db, mentioned_name="Maggi 12 wala box", unit_hint="box", pack_size_hint="12")
        assert res2.sku == "MAGGI-70G-BOX12"
        assert fake_sie.encode_calls == 3
    finally:
        db.close()


def test_sie_stage1_preserved_when_stage2_score_unavailable(isolated_env, monkeypatch):
    Session = isolated_env["session_factory"]
    db = Session()
    try:
        fake_sie = FakeSIEClient()
        monkeypatch.setattr(
            fake_sie,
            "score_candidates",
            lambda query, candidates, model=None: {
                "ok": False,
                "provider": "unavailable",
                "model": model or "unavailable",
                "scores": [],
                "error": "Simulated Stage 2 model unavailable",
            },
        )
        matcher = CatalogueMatcherService(sie_client=fake_sie)
        res = matcher.match_query(db, mentioned_name="Maggi 12 wala box", unit_hint="box", pack_size_hint="12")
        assert res.provider_mode == "real_inference"
        assert res.matching_method == "sie_encode_only"
        assert res.sku == "MAGGI-70G-BOX12"
        assert "Stage 2 unavailable" in res.explanation
    finally:
        db.close()


def test_local_fallback_distinguishable_when_sie_unconfigured(isolated_env):
    Session = isolated_env["session_factory"]
    db = Session()
    try:
        matcher = CatalogueMatcherService()
        assert matcher.sie.is_configured is False
        res = matcher.match_query(db, mentioned_name="Maggi 12 wala box", unit_hint="box", pack_size_hint="12")
        assert res.provider_mode == "local_fallback"
        assert res.matching_method == "fallback_local_lexical"
        assert res.sku == "MAGGI-70G-BOX12"

        # Below threshold unmatched check
        unmatched = matcher.match_query(db, mentioned_name="XYZ Unknown Space Gadget")
        assert unmatched.decision == "UNMATCHED"
        assert unmatched.confidence_score < 0.70
    finally:
        db.close()


def test_guard_blocks_unauthorized_confirmation_and_financial_mismatch():
    guard = OutgoingMessageGuard()

    # 1. Draft falsely claims order is confirmed while PENDING_APPROVAL
    res_confirm = guard.validate_and_guard(
        draft_message="Great news! Your order is confirmed and being dispatched for INR 500.",
        retailer_message="10 packet Maggi",
        language="en",
        order_id="ORD-TEST-1",
        order_status=OrderStatus.PENDING_APPROVAL.value,
        verified_total_amount=865.0,
        items_summary=["Maggi x 10"],
        clarification_questions=[],
        hold_reason=None,
    )
    assert res_confirm.verdict == "REWRITTEN"
    assert "confirmed" not in res_confirm.final_message.lower()
    assert "awaiting wholesaler approval" in res_confirm.final_message.lower()
    assert res_confirm.model_or_provider == "deterministic_local_policy_guard"

    # 2. Valid grounded pending message passes
    res_ok = guard.validate_and_guard(
        draft_message="Hello! Your order request ORD-TEST-1 has been received and is awaiting wholesaler approval. Total: INR 865.00.",
        retailer_message="10 packet Maggi",
        language="en",
        order_id="ORD-TEST-1",
        order_status=OrderStatus.PENDING_APPROVAL.value,
        verified_total_amount=865.0,
        items_summary=["Maggi x 10"],
        clarification_questions=[],
        hold_reason=None,
    )
    assert res_ok.verdict == "PASSED"
