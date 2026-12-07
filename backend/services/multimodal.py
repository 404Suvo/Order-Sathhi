from __future__ import annotations

import base64
import logging
from abc import ABC, abstractmethod
from dataclasses import dataclass

import pymupdf
from google import genai

from backend.config import Settings, get_settings
from backend.prompts.prompts import HANDWRITTEN_OCR_PROMPT
from backend.services.gemini_client import GeminiCallError, GeminiGateway

logger = logging.getLogger(__name__)


@dataclass(slots=True)
class MultimodalExtractionResult:
    ok: bool
    status: str  # "ok" | "unavailable" | "retryable_error" | "error"
    text: str
    provider: str
    error: str | None = None
    page_count: int | None = None
    retryable: bool = False
    retry_after_seconds: float | None = None
    error_code: str | None = None
    quota_type: str | None = None


class AudioTranscriptionProvider(ABC):
    @abstractmethod
    def transcribe(self, audio_bytes: bytes, mime_type: str) -> MultimodalExtractionResult:
        """Transcribe audio bytes into raw text."""


class ImageOCRProvider(ABC):
    @abstractmethod
    def extract_text(self, image_bytes: bytes, mime_type: str) -> MultimodalExtractionResult:
        """Extract handwritten or printed order text from image bytes."""


class GeminiAudioTranscriptionProvider(AudioTranscriptionProvider):
    """Speech-to-text transcription using Gemini Interactions API (gemini-3.5-transcribe)."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def transcribe(self, audio_bytes: bytes, mime_type: str) -> MultimodalExtractionResult:
        if not self.settings.gemini_configured:
            return MultimodalExtractionResult(
                ok=False,
                status="unavailable",
                text="",
                provider="gemini_transcribe_unavailable",
                error=(
                    "Audio transcription provider unavailable: GEMINI_API_KEY is not configured. "
                    "Set GEMINI_API_KEY to enable gemini-3.5-transcribe speech-to-text."
                ),
            )

        b64_audio = base64.b64encode(audio_bytes).decode("ascii")
        gateway = GeminiGateway(self.settings)
        try:
            interaction = gateway.create_interaction(
                client_cls=genai.Client,
                model=self.settings.gemini_transcribe_model,
                input=[
                    {
                        "type": "audio",
                        "data": b64_audio,
                        "mime_type": mime_type,
                    }
                ],
                store=False,
            )
            transcript = (interaction.output_text or "").strip()
            if not transcript:
                return MultimodalExtractionResult(
                    ok=False,
                    status="error",
                    text="",
                    provider=f"gemini:{self.settings.gemini_transcribe_model}",
                    error="Transcription returned empty text.",
                )
            return MultimodalExtractionResult(
                ok=True,
                status="ok",
                text=transcript,
                provider=f"gemini:{self.settings.gemini_transcribe_model}",
            )
        except GeminiCallError as exc:
            logger.warning("Gemini audio transcription failed: %s", exc)
            return MultimodalExtractionResult(
                ok=False,
                status="retryable_error" if exc.retryable else "error",
                text="",
                provider=f"gemini:{self.settings.gemini_transcribe_model}",
                error=f"Audio transcription error: {exc}",
                retryable=exc.retryable,
                retry_after_seconds=exc.retry_after_seconds,
                error_code=exc.error_code,
                quota_type=exc.quota_type,
            )
        except Exception as exc:
            logger.warning("Gemini audio transcription failed: %s", exc)
            return MultimodalExtractionResult(
                ok=False,
                status="error",
                text="",
                provider=f"gemini:{self.settings.gemini_transcribe_model}",
                error=f"Audio transcription error: {exc}",
            )


class GeminiVisionOCRProvider(ImageOCRProvider):
    """Handwritten order list OCR/vision extraction using Gemini 4 Hydrogen."""

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()

    def extract_text(self, image_bytes: bytes, mime_type: str) -> MultimodalExtractionResult:
        if not self.settings.gemini_configured:
            return MultimodalExtractionResult(
                ok=False,
                status="unavailable",
                text="",
                provider="gemini_vision_unavailable",
                error=(
                    "Image OCR provider unavailable: GEMINI_API_KEY is not configured. "
                    "Set GEMINI_API_KEY to enable Gemini Vision handwritten order OCR."
                ),
            )

        b64_image = base64.b64encode(image_bytes).decode("ascii")
        gateway = GeminiGateway(self.settings)
        try:
            interaction = gateway.create_interaction(
                client_cls=genai.Client,
                model=self.settings.gemini_model,
                input=[
                    {"type": "text", "text": HANDWRITTEN_OCR_PROMPT},
                    {"type": "image", "data": b64_image, "mime_type": mime_type},
                ],
                generation_config={"thinking_level": "medium", "max_output_tokens": 2048},
                store=False,
            )
            extracted = (interaction.output_text or "").strip()
            if not extracted:
                return MultimodalExtractionResult(
                    ok=False,
                    status="error",
                    text="",
                    provider=f"gemini_vision:{self.settings.gemini_model}",
                    error="Vision OCR returned empty text.",
                )
            return MultimodalExtractionResult(
                ok=True,
                status="ok",
                text=extracted,
                provider=f"gemini_vision:{self.settings.gemini_model}",
            )
        except GeminiCallError as exc:
            logger.warning("Gemini Vision OCR failed: %s", exc)
            return MultimodalExtractionResult(
                ok=False,
                status="retryable_error" if exc.retryable else "error",
                text="",
                provider=f"gemini_vision:{self.settings.gemini_model}",
                error=f"Vision OCR error: {exc}",
                retryable=exc.retryable,
                retry_after_seconds=exc.retry_after_seconds,
                error_code=exc.error_code,
                quota_type=exc.quota_type,
            )
        except Exception as exc:
            logger.warning("Gemini Vision OCR failed: %s", exc)
            return MultimodalExtractionResult(
                ok=False,
                status="error",
                text="",
                provider=f"gemini_vision:{self.settings.gemini_model}",
                error=f"Vision OCR error: {exc}",
            )


class PDFExtractionService:
    """Extract text from digital PDFs via PyMuPDF and fallback to Vision OCR for scanned PDFs."""

    def __init__(self, ocr_provider: ImageOCRProvider | None = None) -> None:
        self.ocr_provider = ocr_provider or GeminiVisionOCRProvider()

    def extract_pdf(self, pdf_bytes: bytes) -> MultimodalExtractionResult:
        try:
            doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
        except Exception as exc:
            return MultimodalExtractionResult(
                ok=False,
                status="error",
                text="",
                provider="pymupdf",
                error=f"Invalid or corrupted PDF: {exc}",
            )

        page_count = len(doc)
        digital_pages: list[str] = []
        for page in doc:
            page_text = (page.get_text("text") or "").strip()
            if page_text:
                digital_pages.append(page_text)

        combined_digital = "\n".join(digital_pages).strip()
        if len(combined_digital) >= 15:
            doc.close()
            return MultimodalExtractionResult(
                ok=True,
                status="ok",
                text=combined_digital,
                provider="pymupdf_digital_pdf",
                page_count=page_count,
            )

        # Scanned PDF path: render each page to PNG and delegate to ImageOCRProvider
        ocr_pages: list[str] = []
        for idx, page in enumerate(doc):
            pix = page.get_pixmap(dpi=200)
            png_bytes = pix.tobytes("png")
            ocr_res = self.ocr_provider.extract_text(png_bytes, "image/png")
            if not ocr_res.ok:
                doc.close()
                return MultimodalExtractionResult(
                    ok=False,
                    status=ocr_res.status,
                    text="",
                    provider=f"scanned_pdf+{ocr_res.provider}",
                    error=(
                        f"Scanned PDF detected (no embedded text layer on {page_count} page(s)), "
                        f"and OCR provider failed: {ocr_res.error}"
                    ),
                    page_count=page_count,
                    retryable=ocr_res.retryable,
                    retry_after_seconds=ocr_res.retry_after_seconds,
                    error_code=ocr_res.error_code,
                    quota_type=ocr_res.quota_type,
                )
            ocr_pages.append(f"--- Page {idx + 1} ---\n{ocr_res.text}")

        doc.close()
        return MultimodalExtractionResult(
            ok=True,
            status="ok",
            text="\n".join(ocr_pages).strip(),
            provider=f"pymupdf_scanned+{self.ocr_provider.__class__.__name__}",
            page_count=page_count,
        )
