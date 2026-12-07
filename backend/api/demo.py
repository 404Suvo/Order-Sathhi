from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from backend.config import ROOT_DIR

router = APIRouter(prefix="/api/v1/demo", tags=["demo"])

DEMO_DIR = ROOT_DIR / "demo"

DEMO_ASSETS: dict[str, tuple[Path, str, str]] = {
    "handwritten_bengali": (
        DEMO_DIR / "handwritten" / "scenario3_bengali_handwritten.png",
        "image/png",
        "scenario3_bengali_handwritten.png",
    ),
    "voice_hindi_ambiguous": (
        DEMO_DIR / "voice" / "scenario4_hindi_voice.wav",
        "audio/wav",
        "scenario4_hindi_voice.wav",
    ),
    "pdf_credit_violation": (
        DEMO_DIR / "orders" / "scenario5_credit_violation_po.pdf",
        "application/pdf",
        "scenario5_credit_violation_po.pdf",
    ),
}


@router.get("/scenarios")
def list_demo_scenarios():
    return {
        "scenarios": [
            {
                "id": "scenario_1",
                "title": "Scenario 1 — Normal Bengali Order",
                "retailer_id": "RET-001",
                "input_type": "text",
                "language_hint": "bn",
                "text": "Dada, 10 packet Maggi ar 5 litre tel pathaben.",
            },
            {
                "id": "scenario_2",
                "title": "Scenario 2 — Messy Hindi Product Reference",
                "retailer_id": "RET-002",
                "input_type": "text",
                "language_hint": "hi",
                "text": "Maggi 12 wala box 5 bhejna.",
            },
            {
                "id": "scenario_3",
                "title": "Scenario 3 — Handwritten Bengali Order",
                "retailer_id": "RET-001",
                "input_type": "image",
                "language_hint": "bn",
                "asset_key": "handwritten_bengali",
                "asset_url": "/api/v1/demo/assets/handwritten_bengali",
            },
            {
                "id": "scenario_4",
                "title": "Scenario 4 — Ambiguous Hindi Voice Note",
                "retailer_id": "RET-002",
                "input_type": "audio",
                "language_hint": "hi",
                "asset_key": "voice_hindi_ambiguous",
                "asset_url": "/api/v1/demo/assets/voice_hindi_ambiguous",
            },
            {
                "id": "scenario_5",
                "title": "Scenario 5 — Credit Limit Violation PDF PO",
                "retailer_id": "RET-003",
                "input_type": "pdf",
                "language_hint": "bn",
                "asset_key": "pdf_credit_violation",
                "asset_url": "/api/v1/demo/assets/pdf_credit_violation",
            },
        ]
    }


@router.get("/assets/{asset_key}")
def get_demo_asset(asset_key: str):
    item = DEMO_ASSETS.get(asset_key)
    if not item:
        raise HTTPException(status_code=404, detail="Demo asset not found.")
    path, mime, filename = item
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Demo asset file missing on disk.")
    return FileResponse(path=path, media_type=mime, filename=filename)
