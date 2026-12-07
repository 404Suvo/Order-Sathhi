from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.config import ROOT_DIR
from backend.models.models import Product, ProductAlias, Retailer, RetailerPricing

DEMO_DIR = ROOT_DIR / "demo"


def seed_database(db: Session) -> dict[str, int]:
    """Idempotently seed synthetic Indian wholesale retailers, products, and aliases."""
    retailers_path = DEMO_DIR / "retailers.json"
    catalogue_path = DEMO_DIR / "catalogue.json"

    retailers_created = 0
    products_created = 0
    aliases_created = 0

    try:
        if retailers_path.exists():
            retailer_payload = json.loads(retailers_path.read_text(encoding="utf-8"))
            for entry in retailer_payload.get("retailers", []):
                existing = db.get(Retailer, entry["id"])
                if existing is None:
                    db.add(
                        Retailer(
                            id=entry["id"],
                            name=entry["name"],
                            shop_name=entry.get("shop_name", ""),
                            city=entry.get("city", ""),
                            gstin=entry.get("gstin"),
                            phone=entry["phone"],
                            preferred_language=entry.get("preferred_language", "en"),
                            credit_limit=float(entry["credit_limit"]),
                            outstanding_amount=float(entry["outstanding_amount"]),
                            account_status=entry.get("account_status", "ACTIVE"),
                            is_synthetic=bool(entry.get("is_synthetic", True)),
                        )
                    )
                    retailers_created += 1
            db.flush()

        if catalogue_path.exists():
            catalogue_payload = json.loads(catalogue_path.read_text(encoding="utf-8"))
            for entry in catalogue_payload.get("products", []):
                existing = db.get(Product, entry["id"])
                if existing is None:
                    product = Product(
                        id=entry["id"],
                        sku=entry["sku"],
                        name=entry["name"],
                        brand=entry["brand"],
                        variant=entry.get("variant"),
                        pack_size=entry["pack_size"],
                        units_per_box=int(entry.get("units_per_box", 1)),
                        unit=entry["unit"],
                        selling_price=float(entry["selling_price"]),
                        available_stock=int(entry["available_stock"]),
                        category=entry["category"],
                        min_bulk_qty=entry.get("min_bulk_qty"),
                        bulk_discount_pct=float(entry.get("bulk_discount_pct", 0.0)),
                        is_synthetic=True,
                    )
                    db.add(product)
                    db.flush()
                    products_created += 1

                    for alias_item in entry.get("aliases", []):
                        db.add(
                            ProductAlias(
                                product_id=product.id,
                                alias=alias_item["alias"],
                                language=alias_item.get("language", "en"),
                            )
                        )
                        aliases_created += 1

            for sp in catalogue_payload.get("retailer_special_pricing", []):
                exists_sp = (
                    db.query(RetailerPricing)
                    .filter(
                        RetailerPricing.retailer_id == sp["retailer_id"],
                        RetailerPricing.product_id == sp["product_id"],
                    )
                    .first()
                )
                if exists_sp is None:
                    db.add(
                        RetailerPricing(
                            retailer_id=sp["retailer_id"],
                            product_id=sp["product_id"],
                            special_price=float(sp["special_price"]),
                        )
                    )

        db.commit()
    except IntegrityError:
        # Concurrent cold-start workers may seed the same initial records simultaneously.
        db.rollback()
    return {
        "retailers_created": retailers_created,
        "products_created": products_created,
        "aliases_created": aliases_created,
    }
