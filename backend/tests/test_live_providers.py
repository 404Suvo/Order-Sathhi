from __future__ import annotations

import os

import pytest

from backend.config import ROOT_DIR, Settings
from backend.database.seed import seed_database
from backend.database.session import SessionLocal, init_db
from backend.services.catalogue_matcher import CatalogueMatcherService
from backend.services.multimodal import GeminiAudioTranscriptionProvider, GeminiVisionOCRProvider
from backend.services.sie_client import OrderSaathiSIEClient

HAS_SIE = bool(os.environ.get("SIE_API_KEY", "").strip() or os.environ.get("SIE_BASE_URL", "").strip())
HAS_GEMINI = bool(os.environ.get("GEMINI_API_KEY", "").strip())


@pytest.mark.skipif(not HAS_SIE, reason="Requires live SIE_API_KEY / SIE_BASE_URL environment credentials.")
def test_live_sie_encode_and_score():
    sie = OrderSaathiSIEClient(Settings())
    enc = sie.encode_texts(["Maggi 2-Minute Masala Noodles 70g x 12 Box"], is_query=False)
    assert enc["ok"] is True
    assert len(enc["vectors"][0]) > 0

    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
        matcher = CatalogueMatcherService(sie_client=sie)
        res = matcher.match_query(db, mentioned_name="Maggi 12 wala box", unit_hint="box", pack_size_hint="12")
        assert res.provider_mode == "real_inference"
        assert res.sku == "MAGGI-70G-BOX12"
    finally:
        db.close()


@pytest.mark.skipif(not HAS_GEMINI, reason="Requires live GEMINI_API_KEY environment credential.")
def test_live_gemini_multimodal_ocr_and_asr():
    settings = Settings()
    img_bytes = (ROOT_DIR / "demo" / "handwritten" / "scenario3_bengali_handwritten.png").read_bytes()
    ocr = GeminiVisionOCRProvider(settings).extract_text(img_bytes, "image/png")
    assert ocr.ok is True
    assert "Maggi" in ocr.text

    wav_bytes = (ROOT_DIR / "demo" / "voice" / "scenario4_hindi_voice.wav").read_bytes()
    asr = GeminiAudioTranscriptionProvider(settings).transcribe(wav_bytes, "audio/wav")
    assert asr.ok is True
    assert len(asr.text) > 0
