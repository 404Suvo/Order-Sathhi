from __future__ import annotations

import json
import math
import struct
import subprocess
import wave
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

DEMO_DIR = Path(__file__).resolve().parent


def generate_handwritten_image() -> Path:
    out_dir = DEMO_DIR / "handwritten"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "scenario3_bengali_handwritten.png"

    width, height = 900, 620
    img = Image.new("RGB", (width, height), color=(252, 249, 238))
    draw = ImageDraw.Draw(img)

    # Notebook ruled lines
    for y in range(80, height - 40, 48):
        draw.line([(40, y), (width - 40, y)], fill=(208, 222, 238), width=2)
    draw.line([(95, 20), (95, height - 20)], fill=(235, 168, 168), width=2)

    try:
        font_title = ImageFont.truetype("C:/Windows/Fonts/segoepr.ttf", 28)
        font_body = ImageFont.truetype("C:/Windows/Fonts/segoepr.ttf", 26)
    except OSError:
        font_title = ImageFont.load_default()
        font_body = ImageFont.load_default()

    ink = (25, 42, 96)
    draw.text((115, 36), "Order Slip - Ma Tara Enterprise (RET-001)", fill=ink, font=font_title)
    draw.text((115, 92), "1.  10 packet Maggi masala", fill=ink, font=font_body)
    draw.text((115, 140), "2.  5 bag Aashirvaad Atta 5kg", fill=ink, font=font_body)
    draw.text((115, 188), "3.  [unreadable smudge] packet Tata Salt", fill=ink, font=font_body)
    draw.text((115, 236), "4.  3 box Parle-G biscuit", fill=ink, font=font_body)

    # Ink smudge over line 3 quantity area to visually represent an illegible quantity
    draw.ellipse([(155, 192), (355, 228)], fill=(45, 58, 92))
    draw.text((115, 336), "Pathaben kal sokale - Subrata Dada", fill=(60, 75, 110), font=font_body)

    img.save(out_path, format="PNG")
    return out_path


def generate_voice_wav() -> Path:
    out_dir = DEMO_DIR / "voice"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "scenario4_hindi_voice.wav"

    # Attempt Windows SpeechSynthesizer for genuine spoken audio; fallback to clean 16kHz PCM WAV tone if unavailable
    ps_cmd = (
        "Add-Type -AssemblyName System.Speech; "
        "$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
        f"$synth.SetOutputToWaveFile('{out_path.as_posix()}'); "
        "$synth.Speak('Bhai, woh wala tel ke 5 carton bhej dena.'); "
        "$synth.Dispose()"
    )
    try:
        res = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_cmd],
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )
        if res.returncode == 0 and out_path.exists() and out_path.stat().st_size > 1000:
            return out_path
    except Exception:
        pass

    sample_rate = 16000
    duration_s = 1.5
    n_samples = int(sample_rate * duration_s)
    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(n_samples):
            val = int(8000 * math.sin(2.0 * math.pi * 440.0 * i / sample_rate))
            frames.extend(struct.pack("<h", val))
        wf.writeframes(bytes(frames))
    return out_path


def generate_credit_violation_pdf() -> Path:
    out_dir = DEMO_DIR / "orders"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "scenario5_credit_violation_po.pdf"

    c = canvas.Canvas(str(out_path), pagesize=A4)
    width, height = A4
    y = height - 60

    c.setFont("Helvetica-Bold", 16)
    c.drawString(50, y, "PURCHASE ORDER — SYNTHETIC B2B DEMO")
    y -= 26
    c.setFont("Helvetica", 11)
    c.drawString(50, y, "PO Number: PO-2026-RET003-884")
    y -= 18
    c.drawString(50, y, "Retailer: Bhowmik Provision Stores (RET-003), Siliguri")
    y -= 18
    c.drawString(50, y, "Preferred Language: bn | Requested Delivery: 2026-12-08")
    y -= 28

    c.setFont("Helvetica-Bold", 12)
    c.drawString(50, y, "Requested Order Line Items:")
    y -= 22

    c.setFont("Helvetica", 11)
    lines = [
        "10 carton Fortune Sunlite Refined Sunflower Oil 1L x 12 Carton",
        "4 box Tata Tea Gold 250g x 10 Box",
        "5 carton Maggi 2-Minute Masala Noodles 70g x 48 Carton",
    ]
    for line in lines:
        c.drawString(60, y, line)
        y -= 20

    y -= 16
    c.setFont("Helvetica-Oblique", 10)
    c.drawString(50, y, "Note: Synthetic wholesale PO generated for OrderSaathi credit-limit validation demo.")
    c.save()
    return out_path


def write_scenario_specs() -> None:
    orders_dir = DEMO_DIR / "orders"
    expected_dir = DEMO_DIR / "expected_results"
    orders_dir.mkdir(parents=True, exist_ok=True)
    expected_dir.mkdir(parents=True, exist_ok=True)

    (orders_dir / "scenario1_bengali.json").write_text(
        json.dumps(
            {
                "retailer_id": "RET-001",
                "input_type": "text",
                "text": "Dada, 10 packet Maggi ar 5 litre tel pathaben.",
                "language_hint": "bn",
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    (orders_dir / "scenario2_hindi_messy.json").write_text(
        json.dumps(
            {
                "retailer_id": "RET-002",
                "input_type": "text",
                "text": "Maggi 12 wala box 5 bhejna.",
                "language_hint": "hi",
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )

    (expected_dir / "scenarios.json").write_text(
        json.dumps(
            {
                "scenario_1_normal_bengali": {
                    "detected_language": "bn",
                    "expected_skus": ["MAGGI-70G-PKT", "FORTUNE-SUN-1L"],
                    "expected_status": "PENDING_APPROVAL",
                    "expected_reply_language": "bn",
                },
                "scenario_2_messy_hindi": {
                    "detected_language": "hi",
                    "expected_skus": ["MAGGI-70G-BOX12"],
                    "expected_status": "PENDING_APPROVAL",
                },
                "scenario_3_handwritten_bengali": {
                    "input_file": "demo/handwritten/scenario3_bengali_handwritten.png",
                    "expected_status": "NEEDS_CLARIFICATION",
                    "requires_ocr_provider": True,
                },
                "scenario_4_ambiguous_hindi_voice": {
                    "input_file": "demo/voice/scenario4_hindi_voice.wav",
                    "transcript": "Bhai, woh wala tel ke 5 carton bhej dena.",
                    "expected_status": "NEEDS_CLARIFICATION",
                    "must_not_guess_oil_brand": True,
                },
                "scenario_5_credit_limit_violation_pdf": {
                    "input_file": "demo/orders/scenario5_credit_violation_po.pdf",
                    "retailer_id": "RET-003",
                    "expected_status": "HELD",
                    "approval_must_be_blocked": True,
                },
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )


if __name__ == "__main__":
    p1 = generate_handwritten_image()
    p2 = generate_voice_wav()
    p3 = generate_credit_violation_pdf()
    write_scenario_specs()
    print("Generated demo assets:", p1.name, p2.name, p3.name)
