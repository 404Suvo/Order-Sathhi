from __future__ import annotations

from typing import Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, defer, selectinload

from backend.database.session import get_db
from backend.models.models import Product, ProductAlias
from backend.schemas.schemas import (
    CatalogueMatchRequest,
    CatalogueMatchResult,
    ProductCreate,
    ProductOut,
    ProductUpdate,
)
from backend.services.catalogue_matcher import CatalogueMatcherService

router = APIRouter(prefix="/api/v1", tags=["products"])


@router.get("/products", response_model=list[ProductOut])
def list_products(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(Product, Product.embedding_json.is_not(None)).options(
        defer(Product.embedding_json),
        selectinload(Product.aliases),
    )
    if category:
        q = q.filter(Product.category.ilike(f"%{category}%"))
    rows = q.order_by(Product.id.asc()).all()
    if search:
        s = search.lower().strip()
        rows = [
            (p, has_emb)
            for p, has_emb in rows
            if s in p.name.lower()
            or s in p.sku.lower()
            or s in p.brand.lower()
            or any(s in a.alias.lower() for a in p.aliases)
        ]
    return [ProductOut.from_orm_product(p, has_embedding=bool(has_emb)) for p, has_emb in rows]


@router.post("/products", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(payload: ProductCreate, db: Session = Depends(get_db)):
    existing_sku = db.query(Product).filter(Product.sku == payload.sku).first()
    if existing_sku is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Product with SKU '{payload.sku}' already exists.",
        )

    prod_id = payload.id or f"PROD-{uuid4().hex[:6].upper()}"
    if db.get(Product, prod_id) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Product with ID '{prod_id}' already exists.",
        )

    product = Product(
        id=prod_id,
        sku=payload.sku,
        name=payload.name,
        brand=payload.brand,
        variant=payload.variant,
        pack_size=payload.pack_size,
        units_per_box=payload.units_per_box,
        unit=payload.unit,
        selling_price=payload.selling_price,
        available_stock=payload.available_stock,
        category=payload.category,
        min_bulk_qty=payload.min_bulk_qty,
        bulk_discount_pct=payload.bulk_discount_pct,
        is_synthetic=False,
    )
    db.add(product)
    db.flush()

    for alias in payload.aliases:
        db.add(ProductAlias(product_id=product.id, alias=alias.alias, language=alias.language))

    db.commit()
    db.refresh(product)

    # Best-effort SIE embedding sync if configured
    matcher = CatalogueMatcherService()
    if matcher.sie.is_configured:
        matcher.ensure_catalogue_embeddings(db, [product])
        db.refresh(product)

    return ProductOut.from_orm_product(product)


@router.put("/products/{product_id}", response_model=ProductOut)
def update_product(product_id: str, payload: ProductUpdate, db: Session = Depends(get_db)):
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Product '{product_id}' not found.")

    if payload.sku and payload.sku != product.sku:
        dup = db.query(Product).filter(Product.sku == payload.sku, Product.id != product_id).first()
        if dup is not None:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"SKU '{payload.sku}' already in use.")

    update_fields = payload.model_dump(exclude_unset=True, exclude={"aliases"})
    metadata_changed = False
    for field, val in update_fields.items():
        setattr(product, field, val)
        if field in {"name", "brand", "variant", "pack_size", "unit", "category", "sku"}:
            metadata_changed = True

    if payload.aliases is not None:
        product.aliases.clear()
        db.flush()
        for alias in payload.aliases:
            db.add(ProductAlias(product_id=product.id, alias=alias.alias, language=alias.language))
        metadata_changed = True

    if metadata_changed:
        product.embedding_json = None
        product.embedding_model = None
        product.embedding_updated_at = None

    db.commit()
    db.refresh(product)

    if metadata_changed:
        matcher = CatalogueMatcherService()
        if matcher.sie.is_configured:
            matcher.ensure_catalogue_embeddings(db, [product])
            db.refresh(product)

    return ProductOut.from_orm_product(product)


@router.post("/catalogue/match", response_model=CatalogueMatchResult)
def match_catalogue(payload: CatalogueMatchRequest, db: Session = Depends(get_db)):
    matcher = CatalogueMatcherService()
    return matcher.match_query(
        db,
        mentioned_name=payload.query,
        unit_hint=payload.unit_hint,
        brand_hint=payload.brand_hint,
        pack_size_hint=payload.pack_size_hint,
        top_k=payload.top_k,
    )
