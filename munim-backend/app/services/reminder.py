import uuid
from urllib.parse import quote
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.models import Customer, RepaymentPromise, Shop, AuditLog
from app.services.accounting import get_customer_balance

SNIPPETS = {
    "soft": "Namaste {name} ji, {shop} mein aapka ₹{balance} udhaar baaki hai. Kripya apni suvidha se chuka dein ya is link par date batayein: {link}",
    "firm": "Namaste {name} ji, ₹{balance} udhaar ka samay nikal gaya hai. Kripya aaj hi payment ya pakki date is link par confirm karein: {link}",
    "final": "Aakhri reminder {name} ji: ₹{balance} udhaar turant clear karein. Apna jawab yahan record karein: {link}",
}


def create_reminder_link(db: Session, shop: Shop, customer_name: str, tier: str = "soft", base_url: str = "") -> dict:
    customer = (
        db.query(Customer)
        .filter(Customer.shop_id == shop.id, func.lower(Customer.name) == customer_name.lower())
        .first()
    )
    if not customer:
        return {"error": f'Customer "{customer_name}" not found.'}

    token = uuid.uuid4().hex[:10]
    promise = RepaymentPromise(
        shop_id=shop.id,
        customer_id=customer.id,
        token=token,
        tier=tier,
        status="awaiting_customer",
    )
    db.add(promise)
    db.flush()
    db.add(AuditLog(
        shop_id=shop.id,
        action="reminder_created",
        entity_type="repayment_promise",
        entity_id=promise.id,
        details=f"{tier} reminder for {customer.name}",
    ))
    db.commit()
    db.refresh(promise)

    balance = get_customer_balance(db, customer.id)
    link = f"{base_url}/promise/{token}"
    msg = (SNIPPETS.get(tier) or SNIPPETS["soft"]).format(
        name=customer.name, shop=shop.name, balance=f"{balance:g}", link=link
    )
    return {
        "promise_id": promise.id,
        "token": token,
        "customer_name": customer.name,
        "balance": balance,
        "tier": tier,
        "link": link,
        "message": msg,
        "whatsapp_url": f"https://wa.me/?text={quote(msg)}",
    }
