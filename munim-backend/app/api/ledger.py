from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import LedgerEntry, AuditLog, Customer, Product, Shop
from app.api.auth import get_current_shop

router = APIRouter(prefix="/api", tags=["ledger"])


@router.get("/ledger")
def get_ledger(shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    entries = (
        db.query(LedgerEntry)
        .filter(LedgerEntry.shop_id == shop.id)
        .order_by(LedgerEntry.created_at.desc())
        .limit(50)
        .all()
    )
    customers = {c.id: c.name for c in db.query(Customer).filter(Customer.shop_id == shop.id).all()}
    return [
        {
            "id": e.id,
            "customer_id": e.customer_id,
            "customer_name": customers.get(e.customer_id, ""),
            "entry_type": e.entry_type,
            "amount": e.amount,
            "note": e.note,
            "created_at": e.created_at.isoformat() if e.created_at else None,
        }
        for e in entries
    ]


@router.get("/audit-logs")
def get_audit_logs(shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.shop_id == shop.id)
        .order_by(AuditLog.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": l.id,
            "action": l.action,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "details": l.details,
            "created_at": l.created_at.isoformat() if l.created_at else None,
        }
        for l in logs
    ]


@router.get("/dictionary.csv")
def export_dictionary_csv(shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    rows = ["term,replacement,category"]
    for p in db.query(Product).filter(Product.shop_id == shop.id).all():
        rows.append(f'"{p.name}","{p.name}","catalogue_sku"')
    for c in db.query(Customer).filter(Customer.shop_id == shop.id).all():
        rows.append(f'"{c.name}","{c.name}","customer_name"')
    for term in ["udhaar", "baaki", "cheeni", "rupaye", "Haan", "Parle-G", "Monaco"]:
        rows.append(f'"{term}","{term}","kirana_hinglish"')
    return Response(
        content="\n".join(rows),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="munim_flow_dictionary.csv"'},
    )
