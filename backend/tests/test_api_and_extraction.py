from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from backend.config import Settings
from backend.services.extraction import OrderExtractionService


def test_products_retailers_dashboard_and_reject_endpoints(isolated_env):
    client: TestClient = isolated_env["client"]

    # Retailers endpoints
    ret_list = client.get("/api/v1/retailers")
    assert ret_list.status_code == 200
    assert len(ret_list.json()) == 5

    ret_detail = client.get("/api/v1/retailers/RET-001")
    assert ret_detail.status_code == 200
    assert ret_detail.json()["shop_name"] == "Ma Tara Enterprise"

    # Products CRUD + match endpoint
    prod_list = client.get("/api/v1/products")
    assert prod_list.status_code == 200
    assert len(prod_list.json()) == 18

    create_resp = client.post(
        "/api/v1/products",
        json={
            "sku": "AMUL-BUTTER-500G",
            "name": "Amul Pasteurised Butter 500g Pack",
            "brand": "Amul",
            "pack_size": "500g",
            "units_per_box": 1,
            "unit": "packet",
            "selling_price": 275.0,
            "available_stock": 60,
            "category": "Dairy",
            "aliases": [{"alias": "Amul butter 500g", "language": "en"}],
        },
    )
    assert create_resp.status_code == 201
    new_prod_id = create_resp.json()["id"]

    upd_resp = client.put(f"/api/v1/products/{new_prod_id}", json={"selling_price": 280.0, "available_stock": 55})
    assert upd_resp.status_code == 200
    assert upd_resp.json()["selling_price"] == 280.0

    match_resp = client.post("/api/v1/catalogue/match", json={"query": "Maggi 12 wala box", "unit_hint": "box"})
    assert match_resp.status_code == 200
    assert match_resp.json()["sku"] == "MAGGI-70G-BOX12"

    # Reject order flow
    msg_resp = client.post(
        "/api/v1/messages",
        json={"retailer_id": "RET-004", "input_type": "text", "text": "Please send 50 packet Maggi"},
    )
    assert msg_resp.status_code == 201
    order_id = msg_resp.json()["order"]["order_id"]

    rej_resp = client.post(
        f"/api/v1/orders/{order_id}/reject",
        json={"actor": "wholesaler", "reason": "Route delivery postponed for today", "confirmed": True},
    )
    assert rej_resp.status_code == 200
    assert rej_resp.json()["status"] == "REJECTED"

    # Dashboard & Activity & Health
    dash = client.get("/api/v1/dashboard/stats")
    assert dash.status_code == 200
    assert dash.json()["rejected_orders"] == 1

    act = client.get("/api/v1/agent/activity")
    assert act.status_code == 200
    assert len(act.json()) >= 5

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"


def test_pydantic_extraction_bounded_retry_on_malformed_json(monkeypatch):
    settings = Settings(gemini_api_key="test-fake-key-for-unit-retry")
    service = OrderExtractionService(settings=settings)

    # First call returns malformed JSON; second call returns valid schema JSON
    bad_resp = SimpleNamespace(output_text="{bad json not valid")
    good_resp = SimpleNamespace(
        output_text='{"retailer_id": "RET-001", "language": "bn", "items": [{"mentioned_name": "Maggi", "quantity": 10, "unit": "packet"}], "delivery_date": null, "special_instructions": null}'
    )

    mock_client = MagicMock()
    mock_client.interactions.create.side_effect = [bad_resp, good_resp]
    monkeypatch.setattr("backend.services.extraction.genai.Client", lambda api_key: mock_client)

    parsed, meta = service.extract_order(
        retailer_id="RET-001",
        normalized_text="Dada 10 packet Maggi pathaben",
        original_text="Dada 10 packet Maggi pathaben",
        detected_language="bn",
        use_sie_ner=False,
    )
    assert mock_client.interactions.create.call_count == 2
    assert meta["provider_mode"] == "real_inference"
    assert parsed.items[0].mentioned_name == "Maggi"
    assert parsed.items[0].quantity == 10
