from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.database.session import get_db
from backend.models.models import Order, Retailer
from backend.schemas.schemas import OrderBriefOut, RetailerDetailOut, RetailerOut

router = APIRouter(prefix="/api/v1", tags=["retailers"])


@router.get("/retailers", response_model=list[RetailerOut])
def list_retailers(db: Session = Depends(get_db)):
    rows = db.query(Retailer).order_by(Retailer.id.asc()).all()
    return [RetailerOut.model_validate(r) for r in rows]


@router.get("/retailers/{retailer_id}", response_model=RetailerDetailOut)
def get_retailer(retailer_id: str, db: Session = Depends(get_db)):
    retailer = db.get(Retailer, retailer_id)
    if retailer is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Retailer '{retailer_id}' not found.")
    orders = (
        db.query(Order)
        .filter(Order.retailer_id == retailer_id)
        .order_by(Order.created_at.desc())
        .all()
    )
    base = RetailerOut.model_validate(retailer)
    return RetailerDetailOut(
        **base.model_dump(),
        orders=[OrderBriefOut.model_validate(o) for o in orders],
    )
