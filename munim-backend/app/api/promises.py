from datetime import date, datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Customer, RepaymentPromise, Shop, AuditLog
from app.schemas import PromiseSubmitRequest
from app.api.auth import get_current_shop
from app.services.accounting import get_customer_balance
from app.services.validation import validate_promise_text

router = APIRouter(prefix="/api", tags=["promises"])


@router.get("/promises")
def list_promises(shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    today_iso = date.today().isoformat()
    promises = db.query(RepaymentPromise).filter(RepaymentPromise.shop_id == shop.id).order_by(RepaymentPromise.created_at.desc()).all()
    customers = {c.id: c.name for c in db.query(Customer).filter(Customer.shop_id == shop.id).all()}
    out = []
    for p in promises:
        status = p.status
        if status == "pending" and p.due_date and p.due_date < today_iso:
            status = "overdue"
        out.append({
            "id": p.id,
            "token": p.token,
            "customer_id": p.customer_id,
            "customer_name": customers.get(p.customer_id, ""),
            "amount": p.amount,
            "due_date": p.due_date,
            "date_label": p.date_label,
            "tier": p.tier,
            "status": status,
        })
    return out


@router.get("/promise/{token}")
def get_promise_by_token(token: str, db: Session = Depends(get_db)):
    promise = db.query(RepaymentPromise).filter(RepaymentPromise.token == token).first()
    if not promise:
        raise HTTPException(status_code=404, detail="Promise link not found.")
    customer = db.query(Customer).filter(Customer.id == promise.customer_id).first()
    shop = db.query(Shop).filter(Shop.id == promise.shop_id).first()
    return {
        "shop_name": shop.name if shop else "Munim Kirana",
        "customer": {
            "id": customer.id,
            "name": customer.name,
            "language": customer.language,
            "balance": get_customer_balance(db, customer.id),
        },
        "promise": {
            "id": promise.id,
            "token": promise.token,
            "amount": promise.amount,
            "due_date": promise.due_date,
            "date_label": promise.date_label,
            "status": promise.status,
        },
    }


@router.post("/promise/{token}")
def submit_promise(token: str, req: PromiseSubmitRequest, db: Session = Depends(get_db)):
    promise = db.query(RepaymentPromise).filter(RepaymentPromise.token == token).first()
    if not promise:
        raise HTTPException(status_code=404, detail="Invalid or expired promise link.")

    val = validate_promise_text(req.transcript)
    if not val["valid"]:
        raise HTTPException(status_code=400, detail=val["errors"][0])

    if not req.confirm:
        return {**val, "saved": False}

    norm = val["normalized"]
    promise.amount = norm["amount"]
    promise.due_date = norm["due_date"]
    promise.date_label = norm["date_label"]
    promise.raw_transcript = norm["raw_transcript"]
    promise.status = "pending"
    promise.responded_at = datetime.now(timezone.utc)

    db.add(AuditLog(
        shop_id=promise.shop_id,
        action="promise_logged",
        entity_type="repayment_promise",
        entity_id=promise.id,
        details=f"Customer promised ₹{promise.amount:g} on {promise.due_date}",
    ))
    db.commit()
    db.refresh(promise)
    return {
        "ok": True,
        "saved": True,
        "promise": {
            "id": promise.id,
            "amount": promise.amount,
            "due_date": promise.due_date,
            "date_label": promise.date_label,
            "status": promise.status,
        },
        "read_back_text": f"Dhanyavaad! Aapka {promise.date_label} ko ₹{promise.amount:g} dene ka wada save ho gaya.",
    }


@router.post("/promises/{promise_id}/overdue")
def simulate_overdue(promise_id: str, shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    promise = db.query(RepaymentPromise).filter(RepaymentPromise.id == promise_id, RepaymentPromise.shop_id == shop.id).first()
    if not promise:
        raise HTTPException(status_code=404, detail="Promise not found.")
    promise.due_date = (date.today() - timedelta(days=1)).isoformat()
    promise.status = "overdue"
    db.commit()
    return {"ok": True, "status": "overdue"}
