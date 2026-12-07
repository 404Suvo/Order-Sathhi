from __future__ import annotations

import io

import pytest
from fastapi.testclient import TestClient

from backend.models.models import Order, Product, Retailer
from backend.schemas.schemas import OrderApproveRequest, OrderRejectRequest, OrderStatus
from backend.services.agent import OrderApprovalService
from backend.services.credit_checker import check_retailer_credit
from backend.services.inventory import check_inventory_for_item
from backend.services.language import normalize_message_text
from backend.services.pricing import calculate_line_pricing


def test_language_detection_and_normalization():
    bn = normalize_message_text("Dada, ১০ packet Maggi ar ৫ litre tel pathaben.")
    assert bn.detected_language == "bn"
    assert "10 packet Maggi" in bn.normalized_text
    assert "5 litre tel" in bn.normalized_text

    hi = normalize_message_text("Bhai 5 Maggi ke box aur 2 carton tel bhejna.")
    assert hi.detected_language == "hi"
    assert "Maggi" in hi.normalized_text

    en = normalize_message_text("Please send 10 packets of Maggi and 5 litres of oil.")
    assert en.detected_language == "en"
    assert "10 packet" in en.normalized_text


def test_inventory_and_pricing_and_credit(isolated_env):
    Session = isolated_env["session_factory"]
    db = Session()
    try:
        # Stock checks: available, partial, out of stock
        inv_ok = check_inventory_for_item(db, product_id="PROD-001", mentioned_name="Maggi", requested_quantity=10)
        assert inv_ok.status == "AVAILABLE"
        assert inv_ok.allocatable_quantity == 10

        inv_partial = check_inventory_for_item(db, product_id="PROD-018", mentioned_name="Tata Tea", requested_quantity=10)
        assert inv_partial.status == "PARTIAL"
        assert inv_partial.allocatable_quantity == 4

        # Bulk discount pricing (PROD-001 min_bulk_qty=50, bulk_discount_pct=5%)
        p_bulk = calculate_line_pricing(
            db, retailer_id="RET-001", product_id="PROD-001", mentioned_name="Maggi", billable_quantity=50
        )
        assert p_bulk.price_source == "catalogue"
        assert p_bulk.discount_amount == round(50 * 14.0 * 0.05, 2)
        assert p_bulk.line_total == round(50 * 14.0 * 0.95, 2)

        # Retailer special pricing (RET-004 has special_price=152 on PROD-002 vs catalogue 160)
        p_special = calculate_line_pricing(
            db, retailer_id="RET-004", product_id="PROD-002", mentioned_name="Maggi 12", billable_quantity=2
        )
        assert p_special.price_source == "retailer_special"
        assert p_special.applied_unit_price == 152.0
        assert p_special.line_total == 304.0

        # Credit checks: RET-003 has credit_limit=50000, outstanding=42000 -> available=8000
        ret3 = db.get(Retailer, "RET-003")
        assert ret3 is not None
        c_pass = check_retailer_credit(ret3, 5000.0)
        assert c_pass.passed is True
        c_fail = check_retailer_credit(ret3, 12000.0)
        assert c_fail.passed is False
        assert c_fail.credit_exceeded_by == 4000.0

        # Blocked retailer
        ret5 = db.get(Retailer, "RET-005")
        assert ret5 is not None
        c_blocked = check_retailer_credit(ret5, 100.0)
        assert c_blocked.passed is False
        assert "BLOCKED" in c_blocked.reason
    finally:
        db.close()


def test_file_validation_security(isolated_env):
    client: TestClient = isolated_env["client"]

    # Reject empty file
    resp_empty = client.post(
        "/api/v1/messages",
        data={"retailer_id": "RET-001", "input_type": "image"},
        files={"file": ("empty.png", b"", "image/png")},
    )
    assert resp_empty.status_code == 400

    # Reject MIME spoofing (PDF magic bytes uploaded as image)
    resp_spoof = client.post(
        "/api/v1/messages",
        data={"retailer_id": "RET-001", "input_type": "image"},
        files={"file": ("fake.png", b"%PDF-1.4\nfake", "image/png")},
    )
    assert resp_spoof.status_code == 415

    # Reject path traversal on upload fetch
    resp_trav = client.get("/api/v1/uploads/..%2F..%2Fmain.py")
    assert resp_trav.status_code in {400, 404}


def test_approval_duplicate_and_rollback(isolated_env):
    client: TestClient = isolated_env["client"]
    Session = isolated_env["session_factory"]

    # Place a valid order
    resp = client.post(
        "/api/v1/messages",
        json={"retailer_id": "RET-001", "input_type": "text", "text": "Dada, 10 packet Maggi ar 5 litre tel pathaben."},
    )
    assert resp.status_code == 201
    order_id = resp.json()["order"]["order_id"]
    assert resp.json()["order"]["status"] == "PENDING_APPROVAL"

    # Approval without confirmed=True must fail validation
    unconfirmed = client.post(f"/api/v1/orders/{order_id}/approve", json={"confirmed": False})
    assert unconfirmed.status_code == 422

    # Approve properly
    app_resp = client.post(
        f"/api/v1/orders/{order_id}/approve",
        json={"actor": "wholesaler_1", "notes": "Approved for morning dispatch", "confirmed": True},
    )
    assert app_resp.status_code == 200
    assert app_resp.json()["status"] == "CONFIRMED"

    # Verify stock deducted & outstanding increased
    db = Session()
    try:
        maggi = db.get(Product, "PROD-001")
        oil = db.get(Product, "PROD-005")
        ret = db.get(Retailer, "RET-001")
        assert maggi is not None and maggi.available_stock == 490
        assert oil is not None and oil.available_stock == 235
        assert ret is not None and ret.outstanding_amount == 22000.0 + (10 * 14.0 + 5 * 145.0)
    finally:
        db.close()

    # Duplicate approval must return 409 and NOT deduct stock again
    dup_resp = client.post(
        f"/api/v1/orders/{order_id}/approve",
        json={"actor": "wholesaler_1", "confirmed": True},
    )
    assert dup_resp.status_code == 409

    db = Session()
    try:
        maggi = db.get(Product, "PROD-001")
        assert maggi is not None and maggi.available_stock == 490
    finally:
        db.close()


def test_transaction_rollback_when_stock_changes_before_approval(isolated_env):
    client: TestClient = isolated_env["client"]
    Session = isolated_env["session_factory"]

    resp = client.post(
        "/api/v1/messages",
        json={"retailer_id": "RET-002", "input_type": "text", "text": "Maggi 12 wala box 5 bhejna."},
    )
    assert resp.status_code == 201
    order_id = resp.json()["order"]["order_id"]

    # Simulate concurrent depletion of stock in DB right before wholesaler approves
    db = Session()
    try:
        prod = db.get(Product, "PROD-002")
        assert prod is not None
        prod.available_stock = 2
        db.commit()
    finally:
        db.close()

    fail_resp = client.post(f"/api/v1/orders/{order_id}/approve", json={"confirmed": True})
    assert fail_resp.status_code == 422

    # Ensure order rolled back and moved to HELD, and stock remained 2 (not negative)
    db = Session()
    try:
        prod = db.get(Product, "PROD-002")
        ord_row = db.get(Order, order_id)
        assert prod is not None and prod.available_stock == 2
        assert ord_row is not None and ord_row.status == OrderStatus.HELD.value
    finally:
        db.close()
