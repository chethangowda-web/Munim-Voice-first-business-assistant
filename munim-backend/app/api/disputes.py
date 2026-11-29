from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Dispute, Customer, Shop, AuditLog
from app.schemas import DisputeCreateRequest, DisputeResolveRequest
from app.api.auth import get_current_shop

router = APIRouter(prefix="/api/disputes", tags=["disputes"])


@router.get("")
def list_disputes(shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    disputes = db.query(Dispute).filter(Dispute.shop_id == shop.id).order_by(Dispute.created_at.desc()).all()
    customers = {c.id: c.name for c in db.query(Customer).filter(Customer.shop_id == shop.id).all()}
    return [
        {
            "id": d.id,
            "customer_id": d.customer_id,
            "customer_name": customers.get(d.customer_id, ""),
            "transaction_id": d.transaction_id,
            "reason": d.reason,
            "status": d.status,
            "resolution_note": d.resolution_note,
            "created_at": d.created_at.isoformat() if d.created_at else None,
        }
        for d in disputes
    ]


@router.post("")
def create_dispute(req: DisputeCreateRequest, shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    d = Dispute(
        shop_id=shop.id,
        customer_id=req.customer_id,
        transaction_id=req.transaction_id,
        reason=req.reason,
        status="open",
    )
    db.add(d)
    db.flush()
    db.add(AuditLog(shop_id=shop.id, action="dispute_opened", entity_type="dispute", entity_id=d.id, details=req.reason))
    db.commit()
    db.refresh(d)
    return {"id": d.id, "status": d.status, "reason": d.reason}


@router.post("/{dispute_id}/resolve")
def resolve_dispute(dispute_id: str, req: DisputeResolveRequest, shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    d = db.query(Dispute).filter(Dispute.id == dispute_id, Dispute.shop_id == shop.id).first()
    if not d:
        raise HTTPException(status_code=404, detail="Dispute not found.")
    d.status = "resolved"
    d.resolution_note = req.resolution_note
    db.add(AuditLog(shop_id=shop.id, action="dispute_resolved", entity_type="dispute", entity_id=d.id, details=req.resolution_note))
    db.commit()
    return {"ok": True, "id": d.id, "status": d.status}
