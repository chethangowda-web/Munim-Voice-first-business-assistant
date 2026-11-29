from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Customer, RepaymentPromise, Shop
from app.api.auth import get_current_shop
from app.services.accounting import get_customer_balance

router = APIRouter(prefix="/api/customers", tags=["customers"])


@router.get("")
def list_customers(shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    customers = db.query(Customer).filter(Customer.shop_id == shop.id).all()
    result = []
    for c in customers:
        latest_promise = (
            db.query(RepaymentPromise)
            .filter(RepaymentPromise.customer_id == c.id)
            .order_by(RepaymentPromise.created_at.desc())
            .first()
        )
        result.append({
            "id": c.id,
            "name": c.name,
            "phone": c.phone,
            "language": c.language,
            "balance": get_customer_balance(db, c.id),
            "latest_promise": {
                "id": latest_promise.id,
                "token": latest_promise.token,
                "amount": latest_promise.amount,
                "due_date": latest_promise.due_date,
                "date_label": latest_promise.date_label,
                "status": latest_promise.status,
            } if latest_promise else None,
        })
    return result
