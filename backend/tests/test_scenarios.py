from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from backend.config import ROOT_DIR
from backend.services.ingestion import UnifiedIngestionService
from backend.services.multimodal import (
    AudioTranscriptionProvider,
    ImageOCRProvider,
    MultimodalExtractionResult,
)

DEMO_DIR = ROOT_DIR / "demo"


class StubHandwrittenOCRProvider(ImageOCRProvider):
    """Test-only OCR provider exercising the full pipeline with a handwritten Bengali slip transcription."""

    def extract_text(self, image_bytes: bytes, mime_type: str) -> MultimodalExtractionResult:
        return MultimodalExtractionResult(
            ok=True,
            status="ok",
            text="10 packet Maggi masala\n5 bag Aashirvaad Atta 5kg\n[UNREADABLE: smudged qty] packet Tata Salt",
            provider="test_injected_ocr_provider",
        )


class StubHindiVoiceProvider(AudioTranscriptionProvider):
    """Test-only ASR provider exercising the full pipeline for Scenario 4."""

    def transcribe(self, audio_bytes: bytes, mime_type: str) -> MultimodalExtractionResult:
        return MultimodalExtractionResult(
            ok=True,
            status="ok",
            text="Bhai, woh wala tel ke 5 carton bhej dena.",
            provider="test_injected_asr_provider",
        )


def test_scenario_1_normal_bengali_order(isolated_env):
    client: TestClient = isolated_env["client"]
    resp = client.post(
        "/api/v1/messages",
        json={
            "retailer_id": "RET-001",
            "input_type": "text",
            "text": "Dada, 10 packet Maggi ar 5 litre tel pathaben.",
            "language_hint": "bn",
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["message"]["detected_language"] == "bn"
    order = data["order"]
    assert order is not None
    assert order["status"] == "PENDING_APPROVAL"
    skus = {item["sku"] for item in order["items"]}
    assert skus == {"MAGGI-70G-PKT", "FORTUNE-SUN-1L"}
    # 10 * 14 + 5 * 145 = 140 + 725 = 865.0
    assert order["total_amount"] == 865.0
    # Bengali reply generated and guarded
    assert data["reply_message"]["detected_language"] == "bn"
    assert data["guard_log"]["guard_verdict"] == "PASSED"


def test_scenario_2_messy_hindi_product_reference(isolated_env):
    client: TestClient = isolated_env["client"]
    resp = client.post(
        "/api/v1/messages",
        json={
            "retailer_id": "RET-002",
            "input_type": "text",
            "text": "Maggi 12 wala box 5 bhejna.",
            "language_hint": "hi",
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["message"]["detected_language"] == "hi"
    order = data["order"]
    assert order["status"] == "PENDING_APPROVAL"
    assert len(order["items"]) == 1
    item = order["items"][0]
    assert item["sku"] == "MAGGI-70G-BOX12"
    assert item["requested_quantity"] == 5
    assert item["match_confidence"] >= 0.90
    assert len(item["candidates_json"]) >= 2
    assert order["total_amount"] == 5 * 160.0


def test_scenario_3_handwritten_bengali_order_unavailable_and_pipeline(isolated_env):
    client: TestClient = isolated_env["client"]
    img_path = DEMO_DIR / "handwritten" / "scenario3_bengali_handwritten.png"
    img_bytes = img_path.read_bytes()

    # 1) Without GEMINI_API_KEY, ingestion MUST explicitly report PROVIDER_UNAVAILABLE and NOT fabricate OCR
    resp_unavail = client.post(
        "/api/v1/messages",
        data={"retailer_id": "RET-001", "input_type": "image", "language_hint": "bn"},
        files={"file": ("scenario3_bengali_handwritten.png", img_bytes, "image/png")},
    )
    assert resp_unavail.status_code == 201
    unavail_data = resp_unavail.json()
    assert unavail_data["message"]["processing_status"] == "PROVIDER_UNAVAILABLE"
    assert unavail_data["order"] is None
    assert unavail_data["provider_status"]["ingestion_status"] == "unavailable"
    assert unavail_data["message"]["media_filename"] is not None

    # Verify original image is safely retrievable
    media_url = unavail_data["message"]["original_content"]
    img_fetch = client.get(media_url)
    assert img_fetch.status_code == 200

    # 2) With an active ImageOCRProvider, unreadable entries trigger NEEDS_CLARIFICATION
    Session = isolated_env["session_factory"]
    db = Session()
    try:
        import asyncio
        from fastapi import UploadFile
        import io

        svc = UnifiedIngestionService(
            settings=isolated_env["settings"],
            image_provider=StubHandwrittenOCRProvider(),
        )
        upload = UploadFile(file=io.BytesIO(img_bytes), filename="handwritten.png", headers={"content-type": "image/png"})
        res = asyncio.run(
            svc.ingest_and_process(db, retailer_id="RET-001", input_type="image", language_hint="bn", file=upload)
        )
        assert res["order"] is not None
        assert res["order"].status == "NEEDS_CLARIFICATION"
        assert res["message"].extracted_raw_text is not None
        assert any("UNREADABLE" in str(q) or "Missing" in str(q) or "Quantity" in str(q) for q in (res["order"].clarification_questions_json or []))
    finally:
        db.close()


def test_scenario_4_ambiguous_hindi_voice_note_and_clarification(isolated_env):
    client: TestClient = isolated_env["client"]
    wav_path = DEMO_DIR / "voice" / "scenario4_hindi_voice.wav"
    wav_bytes = wav_path.read_bytes()

    # 1) Without GEMINI_API_KEY, audio transcription reports PROVIDER_UNAVAILABLE explicitly
    resp_unavail = client.post(
        "/api/v1/messages",
        data={"retailer_id": "RET-002", "input_type": "audio", "language_hint": "hi"},
        files={"file": ("scenario4_hindi_voice.wav", wav_bytes, "audio/wav")},
    )
    assert resp_unavail.status_code == 201
    assert resp_unavail.json()["message"]["processing_status"] == "PROVIDER_UNAVAILABLE"

    # 2) With active STT provider returning ambiguous "woh wala tel ke 5 carton bhej dena"
    Session = isolated_env["session_factory"]
    db = Session()
    try:
        import asyncio
        import io
        from fastapi import UploadFile

        svc = UnifiedIngestionService(
            settings=isolated_env["settings"],
            audio_provider=StubHindiVoiceProvider(),
        )
        upload = UploadFile(file=io.BytesIO(wav_bytes), filename="voice.wav", headers={"content-type": "audio/wav"})
        res = asyncio.run(
            svc.ingest_and_process(db, retailer_id="RET-002", input_type="audio", language_hint="hi", file=upload)
        )
        order = res["order"]
        assert order is not None
        # MUST NOT guess oil brand -> NEEDS_CLARIFICATION
        assert order.status == "NEEDS_CLARIFICATION"
        assert order.total_amount == 0.0
        order_id = order.order_id
    finally:
        db.close()

    # 3) Retailer clarifies via /clarify endpoint (without repeating qty "5 carton"!) -> resolves cleanly
    clarify_resp = client.post(
        f"/api/v1/orders/{order_id}/clarify",
        json={"retailer_id": "RET-002", "message_text": "Fortune mustard oil carton", "language_hint": "hi"},
    )
    assert clarify_resp.status_code == 200
    c_order = clarify_resp.json()["order"]
    assert c_order["status"] == "PENDING_APPROVAL"
    assert c_order["items"][0]["sku"] == "FORTUNE-MUST-CTN12"
    assert c_order["items"][0]["requested_quantity"] == 5
    assert c_order["total_amount"] == 5 * 1920.0


def test_scenario_5_credit_limit_violation_pdf(isolated_env):
    client: TestClient = isolated_env["client"]
    pdf_path = DEMO_DIR / "orders" / "scenario5_credit_violation_po.pdf"
    pdf_bytes = pdf_path.read_bytes()

    # Digital PDF extracts locally via PyMuPDF without external API keys
    resp = client.post(
        "/api/v1/messages",
        data={"retailer_id": "RET-003", "input_type": "pdf", "language_hint": "bn"},
        files={"file": ("scenario5_credit_violation_po.pdf", pdf_bytes, "application/pdf")},
    )
    assert resp.status_code == 201
    data = resp.json()
    order = data["order"]
    assert order is not None
    assert order["status"] == "HELD"
    assert "Credit limit exceeded" in (order["hold_reason"] or "")
    assert order["total_amount"] > 8000.0

    # Approval MUST be blocked while credit violation stands
    app_fail = client.post(f"/api/v1/orders/{order['order_id']}/approve", json={"confirmed": True})
    assert app_fail.status_code == 422


def test_websocket_broadcasts_live_order_events(isolated_env):
    client: TestClient = isolated_env["client"]
    with client.websocket_connect("/ws/orders") as ws:
        conn_evt = ws.receive_json()
        assert conn_evt["event"] == "connected"

        resp = client.post(
            "/api/v1/messages",
            json={"retailer_id": "RET-004", "input_type": "text", "text": "Please send 50 packet Maggi"},
        )
        assert resp.status_code == 201

        events = [ws.receive_json()["event"] for _ in range(3)]
        assert "message_received" in events
        assert "order_extracted" in events
        assert "order_pending_approval" in events
