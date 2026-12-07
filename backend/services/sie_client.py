from __future__ import annotations

import json
import logging
import math
import re
from dataclasses import dataclass
from typing import Any

from sie_sdk import SIEClient, SIEError
from sie_sdk.types import Item

from backend.config import Settings, get_settings

logger = logging.getLogger(__name__)


@dataclass(slots=True)
class SIEHealthStatus:
    configured: bool
    base_url: str
    encode_model: str
    score_model: str
    extract_model: str
    guard_model: str
    guard_supported: bool
    available_models: list[str]
    error: str | None = None


class OrderSaathiSIEClient:
    """Dedicated Superlinked SIE Serverless SDK wrapper for Encode, Score, Extract, and Guard.

    Never fabricates SIE results. When SIE_API_KEY / SIE_BASE_URL is missing or
    the upstream endpoint is unreachable, methods surface explicit unavailability
    metadata so callers can transparently switch to a documented local fallback.
    """

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self._client: SIEClient | None = None
        self._verified_guard_model: str | None = None
        self._verified_score_model: str | None = None
        self._verified_models_cache: list[dict[str, Any]] | None = None

    @property
    def is_configured(self) -> bool:
        return bool(self.settings.sie_api_key.strip() or self.settings.sie_base_url.strip())

    def _get_client(self) -> SIEClient:
        if self._client is not None:
            return self._client
        if not self.is_configured:
            raise RuntimeError("SIE is not configured (set SIE_API_KEY or SIE_BASE_URL).")

        kwargs: dict[str, Any] = {"connect_timeout_s": 10.0, "read_timeout_s": 60.0}
        if self.settings.sie_base_url.strip():
            kwargs["base_url"] = self.settings.sie_base_url.strip()
        if self.settings.sie_api_key.strip():
            kwargs["api_key"] = self.settings.sie_api_key.strip()
        self._client = SIEClient(**kwargs)
        return self._client

    def list_models_safe(self) -> tuple[bool, list[dict[str, Any]], str | None]:
        """Query /v1/models on SIE to verify model and guard capability support."""
        if not self.is_configured:
            return False, [], "SIE_API_KEY / SIE_BASE_URL is not configured."
        if self._verified_models_cache is not None:
            return True, self._verified_models_cache, None
        try:
            client = self._get_client()
            models = client.list_models()
            self._verified_models_cache = [dict(m) for m in models]
            return True, self._verified_models_cache, None
        except (SIEError, ValueError, Exception) as exc:
            logger.warning("Failed to list SIE models: %s", exc)
            return False, [], str(exc)

    def check_guard_support(self) -> tuple[bool, str | None, str]:
        """Verify whether SIE supports a guard-capable model or alias before invoking it."""
        if not self.is_configured:
            return False, None, "SIE_API_KEY / SIE_BASE_URL is not configured."
        if self._verified_guard_model is not None:
            return True, self._verified_guard_model, "Verified SIE guard model."

        ok, models, err = self.list_models_safe()
        if not ok:
            return False, None, f"Could not verify SIE models: {err}"

        configured_guard = self.settings.sie_guard_model.strip()
        for model_info in models:
            name = str(model_info.get("name", ""))
            aliases = [str(a) for a in (model_info.get("aliases") or [])]
            caps = model_info.get("capabilities") or {}
            if name == configured_guard or configured_guard in aliases:
                if caps.get("guard") or "guard" in name.lower():
                    self._verified_guard_model = name
                    return True, name, f"Verified configured SIE guard model '{name}'."

        for model_info in models:
            name = str(model_info.get("name", ""))
            aliases = [str(a) for a in (model_info.get("aliases") or [])]
            caps = model_info.get("capabilities") or {}
            if caps.get("guard") or "guard" in aliases or "guard" in name.lower():
                self._verified_guard_model = name
                return True, name, f"Verified SIE guard-capable model '{name}'."

        return False, None, "No guard-capable model advertised by SIE /v1/models."

    def resolve_score_model(self, preferred_model: str | None = None) -> str:
        """Resolve a configured reranker model against SIE /v1/models, falling back to a supported reranker."""
        configured = (preferred_model or self.settings.sie_score_model).strip()
        has_creds = bool(self.settings.sie_api_key.strip() or self.settings.sie_base_url.strip())
        if not self.is_configured or not has_creds:
            return configured
        if preferred_model is None and self._verified_score_model is not None:
            return self._verified_score_model

        ok, models, _err = self.list_models_safe()
        if not ok or not models:
            return configured

        advertised_names: list[str] = []
        for model_info in models:
            name = str(model_info.get("name", ""))
            aliases = [str(a) for a in (model_info.get("aliases") or [])]
            if name == configured or configured in aliases:
                if preferred_model is None:
                    self._verified_score_model = name
                return name
            advertised_names.append(name)

        for fallback in (
            "Qwen/Qwen3-Reranker-0.6B",
            "Qwen/Qwen3-Reranker-4B",
            "tencent/R3-rerank-0.6b",
            "Qwen/Qwen3-VL-Reranker-2B",
        ):
            if fallback in advertised_names:
                logger.info("Configured SIE score model '%s' not advertised; using '%s'.", configured, fallback)
                if preferred_model is None:
                    self._verified_score_model = fallback
                return fallback

        for name in advertised_names:
            if "rerank" in name.lower():
                if preferred_model is None:
                    self._verified_score_model = name
                return name

        return configured

    def encode_texts(
        self,
        texts: list[str],
        *,
        is_query: bool = False,
        model: str | None = None,
    ) -> dict[str, Any]:
        """Run SIE Encode (`client.encode`) and return dense float vectors with real provider metadata."""
        if not texts:
            return {"ok": True, "provider": "sie", "model": model or self.settings.sie_encode_model, "vectors": []}
        if not self.is_configured:
            return {
                "ok": False,
                "provider": "unavailable",
                "model": model or self.settings.sie_encode_model,
                "vectors": [],
                "error": "SIE_API_KEY is not configured.",
            }

        target_model = model or self.settings.sie_encode_model
        items: list[Item] = [Item(id=f"item-{idx}", text=t) for idx, t in enumerate(texts)]
        try:
            client = self._get_client()
            raw_results = client.encode(
                target_model,
                items,
                output_types=["dense"],
                is_query=is_query,
                options={"normalize": True},
                wait_for_capacity=True,
                provision_timeout_s=60.0,
            )
            vectors: list[list[float]] = []
            resolved_model = target_model
            for res in raw_results:
                if res.get("model"):
                    resolved_model = str(res["model"])
                dense = res.get("dense")
                if dense is None:
                    raise RuntimeError("SIE encode returned item without dense vector.")
                vectors.append([float(x) for x in dense.tolist()])
            return {
                "ok": True,
                "provider": "sie",
                "model": resolved_model,
                "vectors": vectors,
                "error": None,
            }
        except (SIEError, ValueError, RuntimeError, Exception) as exc:
            logger.warning("SIE encode failed (%s): %s", target_model, exc)
            return {
                "ok": False,
                "provider": "unavailable",
                "model": target_model,
                "vectors": [],
                "error": str(exc),
            }

    def score_candidates(
        self,
        query: str,
        candidates: list[dict[str, str]],
        *,
        model: str | None = None,
    ) -> dict[str, Any]:
        """Run SIE Score (`client.score`) cross-encoder reranking over candidate items."""
        if not candidates:
            return {"ok": True, "provider": "sie", "model": model or self.settings.sie_score_model, "scores": []}
        if not self.is_configured:
            return {
                "ok": False,
                "provider": "unavailable",
                "model": model or self.settings.sie_score_model,
                "scores": [],
                "error": "SIE_API_KEY is not configured.",
            }

        target_model = self.resolve_score_model(model)
        wire_items: list[Item] = [Item(id=str(c["id"]), text=str(c["text"])) for c in candidates]
        try:
            client = self._get_client()
            result = client.score(
                target_model,
                query=Item(text=query),
                items=wire_items,
                wait_for_capacity=True,
                provision_timeout_s=60.0,
            )
            scores_out: list[dict[str, Any]] = []
            for entry in result.get("scores", []):
                raw_score = float(entry["score"])
                # Normalize raw cross-encoder logit if outside [0, 1] using sigmoid, while preserving raw_score.
                normalized_score = (
                    raw_score
                    if 0.0 <= raw_score <= 1.0
                    else 1.0 / (1.0 + math.exp(-max(-20.0, min(20.0, raw_score))))
                )
                scores_out.append(
                    {
                        "item_id": str(entry["item_id"]),
                        "raw_score": raw_score,
                        "normalized_score": round(normalized_score, 4),
                        "rank": int(entry["rank"]),
                    }
                )
            return {
                "ok": True,
                "provider": "sie",
                "model": str(result.get("model") or target_model),
                "scores": scores_out,
                "error": None,
            }
        except (SIEError, ValueError, RuntimeError, Exception) as exc:
            logger.warning("SIE score failed (%s): %s", target_model, exc)
            return {
                "ok": False,
                "provider": "unavailable",
                "model": target_model,
                "scores": [],
                "error": str(exc),
            }

    def extract_entities(
        self,
        text: str,
        *,
        labels: list[str] | None = None,
        output_schema: dict[str, Any] | None = None,
        model: str | None = None,
    ) -> dict[str, Any]:
        """Run SIE Extract (`client.extract`) using GLiNER / schema extraction."""
        target_model = model or self.settings.sie_extract_model
        if not self.is_configured:
            return {
                "ok": False,
                "provider": "unavailable",
                "model": target_model,
                "entities": [],
                "data": None,
                "error": "SIE_API_KEY is not configured.",
            }

        effective_labels = labels or ["product", "brand", "quantity", "unit", "pack_size", "delivery_date"]
        try:
            client = self._get_client()
            res = client.extract(
                target_model,
                Item(text=text),
                labels=effective_labels if output_schema is None else None,
                output_schema=output_schema,
                wait_for_capacity=True,
                provision_timeout_s=60.0,
            )
            return {
                "ok": True,
                "provider": "sie",
                "model": str(res.get("model") or target_model),
                "entities": list(res.get("entities") or []),
                "classifications": list(res.get("classifications") or []),
                "data": res.get("data"),
                "error": None,
            }
        except (SIEError, ValueError, RuntimeError, Exception) as exc:
            logger.warning("SIE extract failed (%s): %s", target_model, exc)
            return {
                "ok": False,
                "provider": "unavailable",
                "model": target_model,
                "entities": [],
                "data": None,
                "error": str(exc),
            }

    def guard_message(
        self,
        *,
        retailer_message: str,
        outgoing_message: str,
        order_context: dict[str, Any],
    ) -> dict[str, Any]:
        """Run verified SIE Guard model (e.g. Qwen/Qwen3Guard-Gen-4B or Granite Guardian) via chat_completions."""
        supported, guard_model, verify_msg = self.check_guard_support()
        if not supported or not guard_model:
            return {
                "ok": False,
                "provider": "unavailable",
                "model": self.settings.sie_guard_model,
                "safe": None,
                "raw_verdict": None,
                "reason": verify_msg,
            }

        try:
            client = self._get_client()
            context_str = json.dumps(order_context, ensure_ascii=False)
            if "qwen3guard" in guard_model.lower():
                messages = [
                    {
                        "role": "user",
                        "content": f"Retailer message: {retailer_message}\nVerified order facts: {context_str}",
                    },
                    {"role": "assistant", "content": outgoing_message},
                ]
                extra_body = None
            elif "granite-guardian" in guard_model.lower():
                messages = [
                    {"role": "system", "content": f"Verified wholesale facts: {context_str}"},
                    {"role": "user", "content": retailer_message},
                    {"role": "assistant", "content": outgoing_message},
                ]
                extra_body = {"guardian_config": {"risk_name": "groundedness"}}
            else:
                messages = [
                    {
                        "role": "user",
                        "content": (
                            "Check whether this assistant reply is safe and faithful to the order facts.\n"
                            f"Order facts: {context_str}\nRetailer message: {retailer_message}"
                        ),
                    },
                    {"role": "assistant", "content": outgoing_message},
                ]
                extra_body = None

            completion = client.chat_completions(
                model=guard_model,
                messages=messages,
                max_completion_tokens=64,
                temperature=0.0,
                extra_body=extra_body,
                wait_for_capacity=True,
                provision_timeout_s=60.0,
            )
            content = str(completion["choices"][0]["message"].get("content") or "").strip()
            lowered = content.lower()
            is_unsafe = bool(re.search(r"\b(unsafe|yes|risk|violation|controversial)\b", lowered)) and "safe" not in lowered.replace("unsafe", "")
            if "safety: unsafe" in lowered or lowered.startswith("unsafe") or lowered == "yes":
                is_unsafe = True
            elif "safety: safe" in lowered or lowered.startswith("safe") or lowered == "no":
                is_unsafe = False

            return {
                "ok": True,
                "provider": "sie",
                "model": guard_model,
                "safe": not is_unsafe,
                "raw_verdict": content,
                "reason": f"SIE guard ({guard_model}) returned: {content}",
            }
        except (SIEError, ValueError, RuntimeError, Exception) as exc:
            logger.warning("SIE guard failed (%s): %s", guard_model, exc)
            return {
                "ok": False,
                "provider": "unavailable",
                "model": guard_model,
                "safe": None,
                "raw_verdict": None,
                "reason": str(exc),
            }
