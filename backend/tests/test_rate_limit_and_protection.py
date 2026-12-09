from __future__ import annotations

import json
import sqlite3
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace
from unittest.mock import MagicMock

import httpx
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from backend.config import Settings, get_settings
from backend.database.session import _ensure_sqlite_message_columns
from backend.models.models import AuditLog, Message, Order
from backend.services.gemini_client import (
    GeminiGateway,
    GeminiRateLimitError,
    reset_gemini_gateway_state,
)


def _make_429_exc(
    *,
    message: str = "Rate limit exceeded",
    code: str = "too_many_requests",
    retry_after: str | None = None,
    retry_after_ms: str | None = None,
) -> Exception:
    headers = {}
    if retry_after is not None:
        headers["retry-after"] = retry_after
    if retry_after_ms is not None:
        headers["retry-after-ms"] = retry_after_ms
    req = httpx.Request("POST", "https://generativelanguage.googleapis.com/v1/interactions")
    body = {"error": {"message": message, "code": code}}
    resp = httpx.Response(429, headers=headers, json=body, request=req)

    exc = Exception(f"Error code: 429 - {json.dumps(body)}")
    exc.status_code = 429  # type: ignore[attr-defined]
    exc.response = resp  # type: ignore[attr-defined]
    exc.body = body  # type: ignore[attr-defined]
    return exc


def _make_status_exc(status_code: int, message: str, code: str = "bad_request") -> Exception:
    req = httpx.Request("POST", "https://generativelanguage.googleapis.com/v1/interactions")
    body = {"error": {"message": message, "code": code}}
    resp = httpx.Response(status_code, json=body, request=req)
    exc = Exception(f"Error code: {status_code} - {json.dumps(body)}")
    exc.status_code = status_code  # type: ignore[attr-defined]
    exc.response = resp  # type: ignore[attr-defined]
    exc.body = body  # type: ignore[attr-defined]
    return exc


def _valid_order_json(retailer_id: str = "RET-001", lang: str = "bn", qty: int = 50) -> str:
    return json.dumps(
        {
            "retailer_id": retailer_id,
            "language": lang,
            "items": [
                {
                    "mentioned_name": "Maggi",
                    "quantity": qty,
                    "unit": "packet",
                    "brand": "Maggi",
                    "is_ambiguous": False,
                }
            ],
            "delivery_date": None,
            "special_instructions": None,
            "requires_clarification": False,
            "clarification_reasons": [],
        }
    )


def test_normal_successful_gemini_request(isolated_env, monkeypatch):
    client: TestClient = isolated_env["client"]
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-normal")
    get_settings.cache_clear()
    reset_gemini_gateway_state()

    extract_resp = SimpleNamespace(output_text=_valid_order_json("RET-001", "bn", 50))
    reply_resp = SimpleNamespace(
        id="int_ok_1",
        steps=[],
        output_text="নমস্কার! আপনার অর্ডার অনুরোধ পাওয়া গেছে এবং হোলসেলার অনুমোদনের অপেক্ষায় আছে।",
    )

    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = [extract_resp, reply_resp]
    monkeypatch.setattr("backend.services.extraction.genai.Client", lambda **kwargs: mock_client)
    monkeypatch.setattr("backend.services.agent.genai.Client", lambda **kwargs: mock_client)

    resp = client.post(
        "/api/v1/messages",
        json={
            "retailer_id": "RET-001",
            "input_type": "text",
            "text": "Dada 50 packet Maggi pathaben.",
            "language_hint": "bn",
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["provider_status"]["extraction_mode"] == "real_inference"
    assert data["message"]["processing_status"] == "PROCESSED"
    assert data["order"] is not None
    assert data["order"]["status"] == "PENDING_APPROVAL"
    assert data["order"]["approval_status"] == "PENDING"
    assert mock_client.interactions.create.call_count == 2


def test_gemini_429_followed_by_successful_retry_respects_retry_after_and_backoff(monkeypatch):
    reset_gemini_gateway_state()
    sleeps: list[float] = []
    settings = Settings(
        gemini_api_key="test-key-retry",
        gemini_max_retries=3,
        gemini_retry_initial_delay_s=0.5,
        gemini_retry_max_delay_s=4.0,
        gemini_retry_jitter_s=0.1,
        gemini_max_retry_wait_s=10.0,
    )
    gateway = GeminiGateway(settings, sleep_fn=sleeps.append)

    err_with_ra = _make_429_exc(message="RPM exceeded", retry_after="2")
    err_no_ra = _make_429_exc(message="RPM exceeded")
    ok_resp = SimpleNamespace(id="int_retry_ok", output_text='{"ok": true}')

    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = [err_with_ra, err_no_ra, ok_resp]

    res = gateway.create_interaction(
        client_cls=lambda **kwargs: mock_client,
        model="gemini-4-hydrogen",
        input="test",
    )
    assert res is ok_resp
    assert mock_client.interactions.create.call_count == 3
    assert len(sleeps) == 2
    # Attempt 0 respected Retry-After: 2 (+ tiny bounded jitter <= 0.25)
    assert 2.0 <= sleeps[0] <= 2.25
    # Attempt 1 used exponential backoff (0.5 * 2^1 = 1.0 + jitter <= 0.1)
    assert 1.0 <= sleeps[1] <= 1.1


def test_repeated_429_exceeding_retry_limit_preserves_message_and_never_creates_order(isolated_env, monkeypatch):
    client: TestClient = isolated_env["client"]
    Session = isolated_env["session_factory"]

    monkeypatch.setenv("GEMINI_API_KEY", "test-key-429-exhaust")
    monkeypatch.setenv("GEMINI_MAX_RETRIES", "2")
    monkeypatch.setenv("GEMINI_RETRY_INITIAL_DELAY_S", "0.001")
    monkeypatch.setenv("GEMINI_RETRY_MAX_DELAY_S", "0.002")
    monkeypatch.setenv("GEMINI_RETRY_JITTER_S", "0.001")
    get_settings.cache_clear()
    reset_gemini_gateway_state()

    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = _make_429_exc(message="RPM limit hit", retry_after="0.001")
    monkeypatch.setattr("backend.services.extraction.genai.Client", lambda **kwargs: mock_client)
    monkeypatch.setattr("backend.services.agent.genai.Client", lambda **kwargs: mock_client)

    resp = client.post(
        "/api/v1/messages",
        json={
            "retailer_id": "RET-001",
            "input_type": "text",
            "text": "Dada 50 packet Maggi pathaben.",
            "language_hint": "bn",
        },
    )
    assert resp.status_code == 201
    data = resp.json()

    # Original message is preserved and marked RETRYABLE_FAILURE; NO order is created!
    assert data["order"] is None
    assert data["reply_message"] is None
    assert data["message"]["original_content"] == "Dada 50 packet Maggi pathaben."
    assert data["message"]["processing_status"] == "RETRYABLE_FAILURE"
    assert "RPM limit hit" in (data["message"]["error_message"] or "")
    assert data["provider_status"]["extraction_failed"] is True
    assert data["provider_status"]["retryable"] is True

    # Bounded retries happened inside GeminiGateway only (1 initial + 2 retries = 3 calls, NOT multiplied by schema loop)
    assert mock_client.interactions.create.call_count == 3

    db = Session()
    try:
        assert db.query(Order).count() == 0
        saved_msg = db.get(Message, data["message"]["id"])
        assert saved_msg is not None and saved_msg.processing_status == "RETRYABLE_FAILURE"
        audit = db.query(AuditLog).filter(AuditLog.message_id == saved_msg.id, AuditLog.step_name == "GEMINI_RATE_LIMITED").first()
        assert audit is not None
    finally:
        db.close()

    # Now Gemini recovers -> retrying the preserved message succeeds & creates exactly 1 order!
    mock_client.interactions.create.side_effect = [
        SimpleNamespace(output_text=_valid_order_json("RET-001", "bn", 50)),
        SimpleNamespace(id="int_rec", steps=[], output_text="অর্ডার গৃহীত হয়েছে।"),
    ]
    retry_resp = client.post(f"/api/v1/messages/{data['message']['id']}/retry")
    assert retry_resp.status_code == 200
    retry_data = retry_resp.json()
    assert retry_data["message"]["id"] == data["message"]["id"]
    assert retry_data["message"]["retry_count"] == 1
    assert retry_data["message"]["processing_status"] == "PROCESSED"
    assert retry_data["order"] is not None
    assert retry_data["order"]["status"] == "PENDING_APPROVAL"

    # Calling retry again must NOT create a duplicate order
    retry_again = client.post(f"/api/v1/messages/{data['message']['id']}/retry")
    assert retry_again.status_code == 200
    assert retry_again.json()["provider_status"]["deduplicated"] is True
    assert retry_again.json()["order"]["order_id"] == retry_data["order"]["order_id"]

    db = Session()
    try:
        assert db.query(Order).count() == 1
    finally:
        db.close()


def test_daily_rpd_429_fails_fast_without_sleeping_hours(monkeypatch):
    reset_gemini_gateway_state()
    sleeps: list[float] = []
    settings = Settings(
        gemini_api_key="test-key-rpd",
        gemini_max_retries=3,
        gemini_max_retry_wait_s=20.0,
    )
    gateway = GeminiGateway(settings, sleep_fn=sleeps.append)

    rpd_exc = _make_429_exc(
        message="Rate limit exceeded for model gemini-4-hydrogen (limit: 20 requests per day on Free Tier). Please retry in 14h47m.",
        retry_after="53220",
    )
    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = rpd_exc

    try:
        gateway.create_interaction(client_cls=lambda **kwargs: mock_client, model="gemini-4-hydrogen", input="hi")
        raise AssertionError("Expected GeminiRateLimitError")
    except GeminiRateLimitError as err:
        assert err.status_code == 429
        assert err.quota_type == "RPD"
        assert err.retry_after_seconds == 53220.0
        assert err.retryable is True

    # Must NOT retry or sleep for 53,220s!
    assert mock_client.interactions.create.call_count == 1
    assert sleeps == []


def test_non_retryable_400_marks_message_failed_without_order(isolated_env, monkeypatch):
    client: TestClient = isolated_env["client"]
    Session = isolated_env["session_factory"]

    monkeypatch.setenv("GEMINI_API_KEY", "test-key-400")
    get_settings.cache_clear()
    reset_gemini_gateway_state()

    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = _make_status_exc(400, "Invalid request payload")
    monkeypatch.setattr("backend.services.extraction.genai.Client", lambda **kwargs: mock_client)

    resp = client.post(
        "/api/v1/messages",
        json={"retailer_id": "RET-001", "input_type": "text", "text": "10 packet Maggi"},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["order"] is None
    assert data["message"]["processing_status"] == "FAILED"
    assert mock_client.interactions.create.call_count == 1

    db = Session()
    try:
        assert db.query(Order).count() == 0
    finally:
        db.close()


def test_clarify_preserves_existing_order_when_gemini_fails(isolated_env, monkeypatch):
    client: TestClient = isolated_env["client"]
    Session = isolated_env["session_factory"]

    # Create an initial NEEDS_CLARIFICATION order offline first
    init_resp = client.post(
        "/api/v1/messages",
        json={"retailer_id": "RET-002", "input_type": "text", "text": "Bhai, woh wala tel ke 5 carton bhej dena."},
    )
    assert init_resp.status_code == 201
    order_id = init_resp.json()["order"]["order_id"]
    assert init_resp.json()["order"]["status"] == "NEEDS_CLARIFICATION"

    # Now enable Gemini and simulate 429 failure during clarification
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-clarify-fail")
    monkeypatch.setenv("GEMINI_MAX_RETRIES", "1")
    monkeypatch.setenv("GEMINI_RETRY_INITIAL_DELAY_S", "0.001")
    get_settings.cache_clear()
    reset_gemini_gateway_state()

    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = _make_429_exc(message="RPM exceeded", retry_after="0.001")
    monkeypatch.setattr("backend.services.extraction.genai.Client", lambda **kwargs: mock_client)

    c_resp = client.post(
        f"/api/v1/orders/{order_id}/clarify",
        json={"retailer_id": "RET-002", "message_text": "Fortune mustard oil carton", "language_hint": "hi"},
    )
    assert c_resp.status_code == 200
    c_data = c_resp.json()
    assert c_data["message"]["processing_status"] == "RETRYABLE_FAILURE"
    assert c_data["reply_message"] is None
    assert c_data["order"]["order_id"] == order_id
    assert c_data["order"]["status"] == "NEEDS_CLARIFICATION"
    assert c_data["order"]["approval_status"] == "NOT_READY"

    db = Session()
    try:
        assert db.query(Order).count() == 1
    finally:
        db.close()


def test_duplicate_message_submission_deduplicates_without_extra_gemini_call(isolated_env, monkeypatch):
    client: TestClient = isolated_env["client"]
    Session = isolated_env["session_factory"]

    monkeypatch.setenv("GEMINI_API_KEY", "test-key-dedup")
    get_settings.cache_clear()
    reset_gemini_gateway_state()

    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = [
        SimpleNamespace(output_text=_valid_order_json("RET-001", "bn", 10)),
        SimpleNamespace(id="int_dup_1", steps=[], output_text="নমস্কার! আপনার অর্ডার অনুরোধ পাওয়া গেছে।"),
    ]
    monkeypatch.setattr("backend.services.extraction.genai.Client", lambda **kwargs: mock_client)
    monkeypatch.setattr("backend.services.agent.genai.Client", lambda **kwargs: mock_client)

    payload = {
        "retailer_id": "RET-001",
        "input_type": "text",
        "text": "Dada 10 packet Maggi pathaben.",
        "language_hint": "bn",
        "idempotency_key": "idem-msg-001",
    }
    r1 = client.post("/api/v1/messages", json=payload)
    r2 = client.post("/api/v1/messages", json=payload)
    # Same content without explicit idempotency key within dedup window also deduplicates
    r3 = client.post(
        "/api/v1/messages",
        json={
            "retailer_id": "RET-001",
            "input_type": "text",
            "text": "Dada 10 packet Maggi pathaben.",
            "language_hint": "bn",
        },
    )

    assert r1.status_code == 201 and r2.status_code == 201 and r3.status_code == 201
    assert r1.json()["order"]["order_id"] == r2.json()["order"]["order_id"] == r3.json()["order"]["order_id"]
    assert r2.json()["provider_status"]["deduplicated"] is True
    assert r3.json()["provider_status"]["deduplicated"] is True
    # Gemini only called for the first submission (1 extraction + 1 reply = 2 calls)
    assert mock_client.interactions.create.call_count == 2

    db = Session()
    try:
        assert db.query(Order).count() == 1
    finally:
        db.close()


def test_multiple_concurrent_order_requests_respect_concurrency_limit(isolated_env, monkeypatch):
    client: TestClient = isolated_env["client"]
    Session = isolated_env["session_factory"]

    monkeypatch.setenv("GEMINI_API_KEY", "test-key-concurrent")
    monkeypatch.setenv("GEMINI_MAX_CONCURRENCY", "2")
    get_settings.cache_clear()
    reset_gemini_gateway_state()

    state_lock = threading.Lock()
    active_calls = 0
    max_observed = 0

    def fake_create(**kwargs):
        nonlocal active_calls, max_observed
        with state_lock:
            active_calls += 1
            if active_calls > max_observed:
                max_observed = active_calls
        try:
            time.sleep(0.05)
            if "response_format" in kwargs:
                # Extract retailer_id from prompt so each concurrent request gets its own valid payload
                prompt = str(kwargs.get("input", ""))
                rid = "RET-001"
                for line in prompt.splitlines():
                    if line.startswith("Retailer ID:"):
                        rid = line.split(":", 1)[1].strip()
                        break
                return SimpleNamespace(output_text=_valid_order_json(rid, "en", 10))
            return SimpleNamespace(id="int_conc", steps=[], output_text="Hello! Your order request is awaiting approval.")
        finally:
            with state_lock:
                active_calls -= 1

    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = fake_create
    monkeypatch.setattr("backend.services.extraction.genai.Client", lambda **kwargs: mock_client)
    monkeypatch.setattr("backend.services.agent.genai.Client", lambda **kwargs: mock_client)

    requests = [
        {"retailer_id": "RET-001", "input_type": "text", "text": "Send 10 packet Maggi order A"},
        {"retailer_id": "RET-002", "input_type": "text", "text": "Send 10 packet Maggi order B"},
        {"retailer_id": "RET-003", "input_type": "text", "text": "Send 10 packet Maggi order C"},
        {"retailer_id": "RET-004", "input_type": "text", "text": "Send 10 packet Maggi order D"},
        {"retailer_id": "RET-001", "input_type": "text", "text": "Send 10 packet Maggi order A"},  # concurrent duplicate!
    ]

    with ThreadPoolExecutor(max_workers=5) as pool:
        futures = [pool.submit(client.post, "/api/v1/messages", json=req) for req in requests]
        responses = [f.result() for f in futures]

    assert all(r.status_code == 201 for r in responses)
    assert max_observed <= 2

    db = Session()
    try:
        # 4 distinct orders created; duplicate concurrent request did NOT create a 5th order!
        assert db.query(Order).count() == 4
    finally:
        db.close()


def test_dashboard_stats_loads_without_ai_calls(isolated_env, monkeypatch):
    client: TestClient = isolated_env["client"]

    # Create a sample order offline first (>= INR 500 MOV -> PENDING_APPROVAL)
    r = client.post(
        "/api/v1/messages",
        json={"retailer_id": "RET-001", "input_type": "text", "text": "50 packet Maggi"},
    )
    assert r.status_code == 201

    monkeypatch.setenv("GEMINI_API_KEY", "test-key-dash")
    monkeypatch.setenv("SIE_API_KEY", "test-sie-dash")
    get_settings.cache_clear()

    gemini_spy = MagicMock(side_effect=AssertionError("Dashboard must never call Gemini"))
    sie_spy = MagicMock(side_effect=AssertionError("Dashboard must never call SIE"))
    monkeypatch.setattr("backend.services.gemini_client.GeminiGateway.create_interaction", gemini_spy)
    monkeypatch.setattr("backend.services.sie_client.OrderSaathiSIEClient.encode_texts", sie_spy)
    monkeypatch.setattr("backend.services.sie_client.OrderSaathiSIEClient.score_candidates", sie_spy)
    monkeypatch.setattr("backend.services.sie_client.OrderSaathiSIEClient.extract_entities", sie_spy)
    monkeypatch.setattr("backend.services.sie_client.OrderSaathiSIEClient.check_guard_support", sie_spy)

    dash = client.get("/api/v1/dashboard/stats")
    assert dash.status_code == 200
    payload = dash.json()
    assert payload["total_orders"] == 1
    assert payload["pending_approvals"] == 1
    assert len(payload["recent_orders"]) == 1
    assert len(payload["low_stock_alerts"]) >= 1
    assert gemini_spy.call_count == 0
    assert sie_spy.call_count == 0


def test_sqlite_legacy_messages_table_migrates_cleanly(tmp_path):
    db_path = tmp_path / "legacy.db"
    conn = sqlite3.connect(db_path)
    conn.execute(
        """
        CREATE TABLE messages (
            id VARCHAR(48) PRIMARY KEY,
            retailer_id VARCHAR(32) NOT NULL,
            direction VARCHAR(16) NOT NULL,
            input_type VARCHAR(16) NOT NULL,
            original_content TEXT NOT NULL,
            media_filename VARCHAR(255),
            media_mime_type VARCHAR(120),
            extracted_raw_text TEXT,
            normalized_text TEXT,
            detected_language VARCHAR(16),
            processing_status VARCHAR(32) NOT NULL,
            extracted_payload_json JSON,
            order_id VARCHAR(48),
            timestamp DATETIME NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()

    eng = create_engine(f"sqlite:///{db_path.as_posix()}", future=True)
    _ensure_sqlite_message_columns(eng)

    conn = sqlite3.connect(db_path)
    cols = {row[1] for row in conn.execute("PRAGMA table_info(messages)").fetchall()}
    conn.close()
    assert {"idempotency_key", "content_hash", "retry_count", "error_message"}.issubset(cols)


def test_503_high_demand_falls_back_immediately_to_healthy_model(isolated_env, monkeypatch):
    client: TestClient = isolated_env["client"]
    Session = isolated_env["session_factory"]

    monkeypatch.setenv("GEMINI_API_KEY", "test-key-503-fallback")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-4-hydrogen")
    monkeypatch.setenv("GEMINI_FALLBACK_MODELS", "gemini-3.5-flash-lite,gemini-3.6-flash")
    monkeypatch.setenv("GEMINI_MAX_RETRIES", "3")
    monkeypatch.setenv("GEMINI_RETRY_INITIAL_DELAY_S", "20.0")
    get_settings.cache_clear()
    reset_gemini_gateway_state()

    called_models: list[str] = []

    def fake_create(**kwargs):
        model = str(kwargs.get("model") or "")
        called_models.append(model)
        if model == "gemini-4-hydrogen":
            raise _make_status_exc(
                503,
                "gemini-4-hydrogen is currently experiencing high demand, spikes in demand are usually temporary. Please try again later.",
                code="UNAVAILABLE",
            )
        if "response_format" in kwargs:
            return SimpleNamespace(output_text=_valid_order_json("RET-001", "bn", 50))
        return SimpleNamespace(
            id="int_fallback_1",
            steps=[],
            output_text="নমস্কার! আপনার ৫০ প্যাকেট ম্যাগি অর্ডার অনুরোধ পাওয়া গেছে।",
        )

    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = fake_create
    monkeypatch.setattr("backend.services.extraction.genai.Client", lambda **kwargs: mock_client)
    monkeypatch.setattr("backend.services.agent.genai.Client", lambda **kwargs: mock_client)

    resp = client.post(
        "/api/v1/messages",
        json={
            "retailer_id": "RET-001",
            "input_type": "text",
            "text": "Dada 50 packet Maggi pathaben.",
            "language_hint": "bn",
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["provider_status"]["extraction_failed"] is False
    assert data["provider_status"]["extraction_mode"] == "real_inference"
    assert data["provider_status"]["extraction_provider"] == "gemini:gemini-3.5-flash-lite"
    assert data["order"] is not None
    assert data["order"]["status"] == "PENDING_APPROVAL"
    # Primary tried once and failed fast -> immediately switched to fallback without 3 retries
    assert called_models[0] == "gemini-4-hydrogen"
    assert called_models.count("gemini-4-hydrogen") == 1
    assert "gemini-3.5-flash-lite" in called_models

    # Next request skips gemini-4-hydrogen directly while overload cooldown is active
    resp2 = client.post(
        "/api/v1/messages",
        json={
            "retailer_id": "RET-004",
            "input_type": "text",
            "text": "Please send 50 packet Maggi",
            "language_hint": "en",
        },
    )
    assert resp2.status_code == 201
    assert resp2.json()["order"] is not None
    assert called_models.count("gemini-4-hydrogen") == 1

    db = Session()
    try:
        assert db.query(Order).count() == 2
    finally:
        db.close()
