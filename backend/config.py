from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = Path(__file__).resolve().parent


def _is_serverless_runtime() -> bool:
    return bool(os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"))


def _default_database_url() -> str:
    if _is_serverless_runtime():
        return "sqlite:////tmp/ordersaathi.db"
    return f"sqlite:///{(BACKEND_DIR / 'ordersaathi.db').as_posix()}"


def _default_upload_dir() -> str:
    if _is_serverless_runtime():
        return "/tmp/uploads"
    return str(BACKEND_DIR / "uploads")


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env files."""

    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "OrderSaathi API"
    app_version: str = "1.0.0"

    # AI Providers
    gemini_api_key: str = ""
    gemini_model: str = "gemini-4-hydrogen"
    gemini_fallback_models: str = "gemini-3.5-flash-lite,gemini-3.6-flash,gemini-3.5-flash"
    gemini_transcribe_model: str = "gemini-3.5-transcribe"
    gemini_timeout_seconds: float = 30.0
    gemini_max_retries: int = 3
    gemini_retry_initial_delay_s: float = 1.0
    gemini_retry_max_delay_s: float = 15.0
    gemini_retry_jitter_s: float = 0.5
    gemini_max_retry_wait_s: float = 20.0
    gemini_overload_cooldown_seconds: float = 45.0
    gemini_max_concurrency: int = 2
    message_dedup_window_seconds: int = 60

    sie_api_key: str = ""
    sie_base_url: str = ""
    sie_encode_model: str = "BAAI/bge-m3"
    sie_score_model: str = "Qwen/Qwen3-Reranker-0.6B"
    sie_extract_model: str = "urchade/gliner_multi-v2.1"
    sie_decide_model: str = "fastino/GLiNER2.5-Decide"
    sie_guard_model: str = "Qwen/Qwen3Guard-Gen-4B"

    # Database & Server
    database_url: str = Field(default_factory=_default_database_url)
    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    cors_origin_regex: str = ""
    upload_dir: str = Field(default_factory=_default_upload_dir)
    max_upload_mb: int = 15

    # Matching Thresholds
    match_auto_select_threshold: float = 0.90
    match_confirm_threshold: float = 0.70

    # Business Policies
    minimum_order_value_inr: float = 500.0
    default_currency: str = "INR"

    @property
    def effective_database_url(self) -> str:
        url = (self.database_url or "").strip()
        if not url:
            return _default_database_url()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        return url

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def upload_path(self) -> Path:
        path = Path(self.upload_dir)
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip())

    @property
    def gemini_fallback_model_list(self) -> list[str]:
        primary = (self.gemini_model or "").strip()
        seen = {primary} if primary else set()
        models: list[str] = []
        for item in (self.gemini_fallback_models or "").split(","):
            candidate = item.strip()
            if candidate and candidate not in seen:
                seen.add(candidate)
                models.append(candidate)
        return models

    @property
    def sie_configured(self) -> bool:
        return bool(self.sie_api_key.strip() or self.sie_base_url.strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
