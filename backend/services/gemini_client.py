from __future__ import annotations

import hashlib
import logging
import random
import re
import threading
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from typing import Any, Callable

from google import genai

from backend.config import Settings, get_settings

logger = logging.getLogger(__name__)

_RETRY_DURATION_RE = re.compile(
    r"retry\s+in\s+(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+(?:\.\d+)?)s)?",
    re.IGNORECASE,
)


@dataclass(slots=True)
class RateLimitDetails:
    status_code: int | None
    error_code: str | None
    message: str
    retry_after_seconds: float | None
    quota_type: str | None
    retryable: bool
    raw_body: Any = None


class GeminiCallError(RuntimeError):
    """Structured error raised when a Gemini Interactions request fails."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        error_code: str | None = None,
        retryable: bool = False,
        retry_after_seconds: float | None = None,
        quota_type: str | None = None,
        raw_body: Any = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code
        self.retryable = retryable
        self.retry_after_seconds = retry_after_seconds
        self.quota_type = quota_type
        self.raw_body = raw_body


class GeminiRateLimitError(GeminiCallError):
    """Raised when Gemini returns HTTP 429 Too Many Requests."""


_STATE_LOCK = threading.Lock()
_SEMAPHORES: dict[int, threading.BoundedSemaphore] = {}
_COOLDOWN_UNTIL: dict[tuple[str, str], tuple[float, RateLimitDetails]] = {}
_CLIENT_CACHE: dict[tuple[str, int], Any] = {}


def reset_gemini_gateway_state() -> None:
    """Clear cached clients, semaphores, and cooldowns (primarily for tests)."""
    with _STATE_LOCK:
        _SEMAPHORES.clear()
        _COOLDOWN_UNTIL.clear()
        _CLIENT_CACHE.clear()


def _get_semaphore(limit: int) -> threading.BoundedSemaphore:
    bounded = max(1, int(limit))
    with _STATE_LOCK:
        sem = _SEMAPHORES.get(bounded)
        if sem is None:
            sem = threading.BoundedSemaphore(bounded)
            _SEMAPHORES[bounded] = sem
        return sem


def _key_fingerprint(api_key: str) -> str:
    return hashlib.sha256(api_key.encode("utf-8")).hexdigest()[:16]


def _parse_retry_after_header(headers: Any) -> float | None:
    if not headers:
        return None
    lower_map = {str(k).lower(): str(v) for k, v in headers.items()}

    ms_val = lower_map.get("retry-after-ms")
    if ms_val:
        try:
            return max(0.0, float(ms_val) / 1000.0)
        except ValueError:
            pass

    ra_val = lower_map.get("retry-after")
    if ra_val:
        try:
            return max(0.0, float(ra_val))
        except ValueError:
            pass
        try:
            dt = parsedate_to_datetime(ra_val)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=UTC)
            return max(0.0, (dt - datetime.now(UTC)).total_seconds())
        except (ValueError, TypeError):
            pass

    reset_val = lower_map.get("x-ratelimit-reset-after")
    if reset_val:
        try:
            return max(0.0, float(reset_val))
        except ValueError:
            pass

    return None


def _parse_retry_delay_from_body(body: Any, message: str) -> float | None:
    if isinstance(body, dict):
        err = body.get("error") if isinstance(body.get("error"), dict) else body
        details = err.get("details") if isinstance(err, dict) else None
        if isinstance(details, list):
            for item in details:
                if isinstance(item, dict) and item.get("retryDelay"):
                    raw = str(item["retryDelay"]).strip().rstrip("s")
                    try:
                        return max(0.0, float(raw))
                    except ValueError:
                        pass

    m = _RETRY_DURATION_RE.search(message)
    if m:
        hours = float(m.group(1) or 0)
        mins = float(m.group(2) or 0)
        secs = float(m.group(3) or 0)
        total = hours * 3600.0 + mins * 60.0 + secs
        if total > 0:
            return total
    return None


def _classify_quota_type(message: str) -> str | None:
    low = message.lower()
    if any(tok in low for tok in ("requests per day", "per day", "daily limit", "rpd")):
        return "RPD"
    if any(tok in low for tok in ("tokens per minute", "tpm")):
        return "TPM"
    if any(tok in low for tok in ("requests per minute", "rpm")):
        return "RPM"
    if "concurrent" in low:
        return "CONCURRENCY"
    return None


def _extract_error_details(exc: BaseException, max_retry_wait_s: float) -> RateLimitDetails:
    status_code = getattr(exc, "status_code", None)
    if status_code is None:
        status_code = getattr(exc, "code", None)
    response = getattr(exc, "response", None)
    if status_code is None and response is not None:
        status_code = getattr(response, "status_code", None)

    raw_body = getattr(exc, "body", None)
    if raw_body is None and response is not None:
        try:
            raw_body = response.json()
        except Exception:
            try:
                raw_body = response.text
            except Exception:
                raw_body = None

    error_code: str | None = None
    body_message: str | None = None
    if isinstance(raw_body, dict):
        err_obj = raw_body.get("error") if isinstance(raw_body.get("error"), dict) else raw_body
        if isinstance(err_obj, dict):
            if err_obj.get("code") is not None:
                error_code = str(err_obj.get("code"))
            if err_obj.get("message"):
                body_message = str(err_obj.get("message"))

    message = body_message or str(exc) or "Gemini API error"
    headers = getattr(response, "headers", None) if response is not None else None
    retry_after = _parse_retry_after_header(headers)
    if retry_after is None:
        retry_after = _parse_retry_delay_from_body(raw_body, message)

    quota_type = _classify_quota_type(message)

    is_429 = status_code == 429 or "429" in str(exc) or "too_many_requests" in message.lower()
    if is_429 and status_code is None:
        status_code = 429

    if is_429:
        if quota_type == "RPD" or (retry_after is not None and retry_after > max_retry_wait_s):
            retryable_inline = False
        else:
            retryable_inline = True
    elif status_code in (408, 500, 502, 503, 504):
        retryable_inline = True
    elif status_code is not None and 400 <= int(status_code) < 500:
        retryable_inline = False
    else:
        exc_name = type(exc).__name__.lower()
        retryable_inline = any(
            tok in exc_name or tok in message.lower()
            for tok in ("timeout", "timed out", "connection", "temporarily", "unavailable", "reset")
        )

    return RateLimitDetails(
        status_code=int(status_code) if isinstance(status_code, int) else None,
        error_code=error_code,
        message=message,
        retry_after_seconds=retry_after,
        quota_type=quota_type,
        retryable=retryable_inline,
        raw_body=raw_body,
    )


def create_gemini_client(
    *,
    api_key: str,
    timeout_seconds: float,
    client_cls: Callable[..., Any] | None = None,
) -> tuple[Any, bool]:
    """Build or reuse a Gemini SDK client with SDK-level blind retries disabled."""
    factory = client_cls or genai.Client
    timeout_ms = max(1000, int(timeout_seconds * 1000))
    is_default = factory is genai.Client

    if is_default:
        cache_key = (_key_fingerprint(api_key), timeout_ms)
        with _STATE_LOCK:
            cached = _CLIENT_CACHE.get(cache_key)
        if cached is not None:
            return cached, True

    try:
        client = factory(
            api_key=api_key,
            http_options={
                "timeout": timeout_ms,
                "retry_options": {"attempts": 1},
            },
        )
    except TypeError:
        client = factory(api_key=api_key)

    if is_default:
        cache_key = (_key_fingerprint(api_key), timeout_ms)
        with _STATE_LOCK:
            _CLIENT_CACHE[cache_key] = client

    return client, is_default


def _is_overload_or_unavailable_error(details: RateLimitDetails) -> bool:
    if details.status_code == 429:
        return False
    if details.status_code in (404, 500, 502, 503, 504):
        return True
    if details.status_code is None and details.retryable:
        return True
    low = (details.message or "").lower()
    return any(
        tok in low
        for tok in ("high demand", "overloaded", "unavailable", "timed out", "timeout", "not found")
    )


def _should_fallback_model(exc: GeminiCallError) -> bool:
    if isinstance(exc, GeminiRateLimitError) or exc.status_code == 429:
        return False
    if exc.status_code in (404, 500, 502, 503, 504):
        return True
    if exc.status_code is None and exc.retryable:
        return True
    low = str(exc).lower()
    return any(
        tok in low
        for tok in ("high demand", "overloaded", "unavailable", "timed out", "timeout", "not found")
    )


class GeminiGateway:
    """Thread-safe Gemini Interactions gateway with concurrency limits, retry-after handling, and backoff."""

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        sleep_fn: Callable[[float], None] | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._sleep = sleep_fn or time.sleep

    def _mark_overload_cooldown(self, model: str, details: RateLimitDetails) -> None:
        if not self.settings.gemini_configured:
            return
        cooldown_s = max(5.0, float(self.settings.gemini_overload_cooldown_seconds))
        ck = (_key_fingerprint(self.settings.gemini_api_key.strip()), model)
        with _STATE_LOCK:
            _COOLDOWN_UNTIL[ck] = (time.monotonic() + cooldown_s, details)

    def is_in_cooldown(self, model: str) -> RateLimitDetails | None:
        if not self.settings.gemini_configured:
            return None
        ck = (_key_fingerprint(self.settings.gemini_api_key.strip()), model)
        now = time.monotonic()
        with _STATE_LOCK:
            entry = _COOLDOWN_UNTIL.get(ck)
            if entry is None:
                return None
            until, details = entry
            if now >= until:
                _COOLDOWN_UNTIL.pop(ck, None)
                return None
            return details

    def _compute_backoff(self, attempt: int, retry_after_seconds: float | None) -> float:
        jitter = random.uniform(0.0, max(0.0, float(self.settings.gemini_retry_jitter_s)))
        if retry_after_seconds is not None and retry_after_seconds > 0:
            return min(float(self.settings.gemini_max_retry_wait_s), retry_after_seconds + min(jitter, 0.25))
        base = float(self.settings.gemini_retry_initial_delay_s) * (2.0**attempt)
        capped = min(float(self.settings.gemini_retry_max_delay_s), base)
        return capped + jitter

    def create_interaction(
        self,
        *,
        client_cls: Callable[..., Any] | None = None,
        max_retries: int | None = None,
        fail_fast_on_overload: bool = False,
        **kwargs: Any,
    ) -> Any:
        if not self.settings.gemini_configured:
            raise GeminiCallError("GEMINI_API_KEY is not configured.", retryable=False)

        api_key = self.settings.gemini_api_key.strip()
        model = str(kwargs.get("model") or self.settings.gemini_model)
        client, is_default_sdk = create_gemini_client(
            api_key=api_key,
            timeout_seconds=self.settings.gemini_timeout_seconds,
            client_cls=client_cls,
        )

        if is_default_sdk:
            active_cooldown = self.is_in_cooldown(model)
            if active_cooldown is not None:
                if active_cooldown.status_code == 429:
                    raise GeminiRateLimitError(
                        active_cooldown.message,
                        status_code=active_cooldown.status_code or 429,
                        error_code=active_cooldown.error_code or "too_many_requests",
                        retryable=True,
                        retry_after_seconds=active_cooldown.retry_after_seconds,
                        quota_type=active_cooldown.quota_type,
                        raw_body=active_cooldown.raw_body,
                    )
                raise GeminiCallError(
                    active_cooldown.message,
                    status_code=active_cooldown.status_code,
                    error_code=active_cooldown.error_code,
                    retryable=active_cooldown.retryable,
                    retry_after_seconds=active_cooldown.retry_after_seconds,
                    quota_type=active_cooldown.quota_type,
                    raw_body=active_cooldown.raw_body,
                )

        retries = self.settings.gemini_max_retries if max_retries is None else max(0, int(max_retries))
        sem = _get_semaphore(self.settings.gemini_max_concurrency)
        acquire_timeout = max(1.0, float(self.settings.gemini_timeout_seconds))

        call_kwargs = dict(kwargs)
        if is_default_sdk and "timeout" not in call_kwargs:
            call_kwargs["timeout"] = float(self.settings.gemini_timeout_seconds)

        for attempt in range(retries + 1):
            acquired = sem.acquire(timeout=acquire_timeout)
            if not acquired:
                raise GeminiCallError(
                    "Timed out waiting for available Gemini concurrency slot.",
                    status_code=429,
                    error_code="concurrency_limit_timeout",
                    retryable=True,
                    quota_type="CONCURRENCY",
                )
            delay_s = 0.0
            try:
                return client.interactions.create(**call_kwargs)
            except Exception as exc:
                details = _extract_error_details(exc, float(self.settings.gemini_max_retry_wait_s))
                is_429 = details.status_code == 429

                if is_429 and not details.retryable:
                    if is_default_sdk:
                        cooldown_s = min(float(details.retry_after_seconds or 60.0), 120.0)
                        ck = (_key_fingerprint(api_key), model)
                        with _STATE_LOCK:
                            _COOLDOWN_UNTIL[ck] = (time.monotonic() + max(5.0, cooldown_s), details)
                    logger.warning(
                        "Gemini rate limit cannot be retried inline (model=%s, quota=%s, retry_after=%ss): %s",
                        model,
                        details.quota_type,
                        details.retry_after_seconds,
                        details.message,
                    )
                    raise GeminiRateLimitError(
                        details.message,
                        status_code=429,
                        error_code=details.error_code or "too_many_requests",
                        retryable=True,
                        retry_after_seconds=details.retry_after_seconds,
                        quota_type=details.quota_type,
                        raw_body=details.raw_body,
                    ) from exc

                if fail_fast_on_overload and _is_overload_or_unavailable_error(details):
                    if is_default_sdk:
                        self._mark_overload_cooldown(model, details)
                    logger.warning(
                        "Gemini model %s overloaded/unavailable (status=%s); failing fast for fallback: %s",
                        model,
                        details.status_code,
                        details.message,
                    )
                    raise GeminiCallError(
                        details.message,
                        status_code=details.status_code,
                        error_code=details.error_code,
                        retryable=details.retryable,
                        retry_after_seconds=details.retry_after_seconds,
                        quota_type=details.quota_type,
                        raw_body=details.raw_body,
                    ) from exc

                if not details.retryable or attempt >= retries:
                    logger.warning(
                        "Gemini request failed after %d attempt(s) (status=%s, retryable=%s): %s",
                        attempt + 1,
                        details.status_code,
                        details.retryable,
                        details.message,
                    )
                    err_cls = GeminiRateLimitError if is_429 else GeminiCallError
                    raise err_cls(
                        details.message,
                        status_code=details.status_code,
                        error_code=details.error_code,
                        retryable=details.retryable,
                        retry_after_seconds=details.retry_after_seconds,
                        quota_type=details.quota_type,
                        raw_body=details.raw_body,
                    ) from exc

                delay_s = self._compute_backoff(attempt, details.retry_after_seconds)
                logger.warning(
                    "Gemini transient error (status=%s, attempt=%d/%d); retrying in %.2fs: %s",
                    details.status_code,
                    attempt + 1,
                    retries + 1,
                    delay_s,
                    details.message,
                )
            finally:
                sem.release()

            self._sleep(delay_s)

        raise GeminiCallError("Gemini request exhausted retries.", retryable=True)

    def create_interaction_with_fallback(
        self,
        *,
        client_cls: Callable[..., Any] | None = None,
        max_retries: int | None = None,
        fallback_models: list[str] | None = None,
        **kwargs: Any,
    ) -> tuple[Any, str]:
        """Execute an Interactions request with automatic fallback when primary model is overloaded."""
        primary = str(kwargs.get("model") or self.settings.gemini_model).strip()
        extras = self.settings.gemini_fallback_model_list if fallback_models is None else fallback_models
        candidates: list[str] = [primary]
        for raw in extras:
            cleaned = (raw or "").strip()
            if cleaned and cleaned not in candidates:
                candidates.append(cleaned)

        last_err: GeminiCallError | None = None
        for idx, candidate in enumerate(candidates):
            has_more = idx < len(candidates) - 1
            if has_more:
                cooldown = self.is_in_cooldown(candidate)
                if cooldown is not None and (
                    cooldown.status_code != 429 or cooldown.quota_type == "CONCURRENCY"
                ):
                    last_err = GeminiCallError(
                        cooldown.message,
                        status_code=cooldown.status_code,
                        error_code=cooldown.error_code,
                        retryable=cooldown.retryable,
                        retry_after_seconds=cooldown.retry_after_seconds,
                        quota_type=cooldown.quota_type,
                        raw_body=cooldown.raw_body,
                    )
                    continue

            call_kwargs = dict(kwargs)
            call_kwargs["model"] = candidate
            try:
                interaction = self.create_interaction(
                    client_cls=client_cls,
                    max_retries=max_retries,
                    fail_fast_on_overload=has_more,
                    **call_kwargs,
                )
                if idx > 0:
                    logger.info(
                        "Gemini fallback succeeded with model=%s (primary=%s unavailable).",
                        candidate,
                        primary,
                    )
                return interaction, candidate
            except GeminiCallError as exc:
                last_err = exc
                if has_more and _should_fallback_model(exc):
                    logger.warning(
                        "Gemini model %s failed (%s); falling back to %s",
                        candidate,
                        exc,
                        candidates[idx + 1],
                    )
                    continue
                raise

        assert last_err is not None
        raise last_err
