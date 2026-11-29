from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Product, Transaction, Customer, Shop, AuditLog
from app.schemas import DictateParseRequest, ConfirmActionRequest
from app.api.auth import get_current_shop
from app.services.ai_extraction import (
    detect_intent,
    parse_sale_transcript,
    parse_stock_transcript,
    parse_expense_transcript,
    parse_payment_transcript,
    parse_reminder_transcript,
    parse_query_transcript,
)
from app.services.validation import validate_sale_draft
from app.services.accounting import commit_sale, commit_repayment, get_customer_balance, get_daily_summary
from app.services.reminder import create_reminder_link

router = APIRouter(prefix="/api", tags=["transactions"])


@router.get("/transactions")
def list_transactions(shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    txs = (
        db.query(Transaction)
        .filter(Transaction.shop_id == shop.id)
        .order_by(Transaction.created_at.desc())
        .limit(40)
        .all()
    )
    customers = {c.id: c.name for c in db.query(Customer).filter(Customer.shop_id == shop.id).all()}
    return [
        {
            "id": t.id,
            "tx_type": t.tx_type,
            "customer_name": customers.get(t.customer_id, t.title or "Shop"),
            "total": t.total_amount,
            "cash": t.cash_amount,
            "upi": t.upi_amount,
            "credit": t.credit_amount,
            "raw_transcript": t.raw_transcript,
            "items": [{"name": i.product_name, "qty": i.qty, "unit": i.unit} for i in t.items],
            "created_at": t.created_at.isoformat() if t.created_at else None,
        }
        for t in txs
    ]


@router.post("/dictate/parse")
def parse_dictation(req: DictateParseRequest, request: Request, shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    text = (req.transcript or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Transcript cannot be empty.")

    products = db.query(Product).filter(Product.shop_id == shop.id).all()
    catalogue = [{"name": p.name, "unit": p.unit, "price": p.price} for p in products]
    intent = detect_intent(text, req.mode)

    if intent == "stock":
        parsed = parse_stock_transcript(text, catalogue)
        valid = bool(parsed["item_name"] and parsed["qty"] and parsed["qty"] > 0)
        return {
            "intent": "stock",
            "valid": valid,
            "normalized": parsed,
            "read_back_text": f"Inventory: {parsed['qty']:g} {parsed['unit']} {parsed['item_name']} stock mein add karun?" if valid else "Stock quantity or item missing.",
        }

    if intent == "expense":
        parsed = parse_expense_transcript(text)
        valid = bool(parsed["amount"] and parsed["amount"] > 0)
        return {
            "intent": "expense",
            "valid": valid,
            "normalized": parsed,
            "read_back_text": f"Expense: {parsed['title']}, ₹{parsed['amount']:g} ({parsed['payment_mode'].upper()}). Save karun?" if valid else "Expense amount missing.",
        }

    if intent == "payment":
        parsed = parse_payment_transcript(text)
        valid = bool(parsed["customer_name"] and parsed["amount"] and parsed["amount"] > 0)
        return {
            "intent": "payment",
            "valid": valid,
            "parsed": parsed,
            "read_back_text": f"{parsed['customer_name']} ne ₹{parsed['amount']:g} jama kiye. Udhaar se kam karun?" if valid else "Customer or amount missing.",
        }

    if intent == "reminder":
        parsed = parse_reminder_transcript(text)
        origin = str(request.base_url).rstrip("/")
        rem = create_reminder_link(db, shop, parsed["customer_name"], parsed["tier"], origin)
        if "error" in rem:
            return {"intent": "reminder", "valid": False, "errors": [rem["error"]], "read_back_text": rem["error"]}
        return {
            "intent": "reminder",
            "valid": True,
            "reminder": rem,
            "read_back_text": f"{rem['customer_name']} ka ₹{rem['balance']:g} udhaar reminder tayyar hai.",
        }

    if intent == "query":
        parsed = parse_query_transcript(text)
        if parsed["query_type"] == "sales_today":
            s = get_daily_summary(db, shop.id)
            return {"intent": "query", "valid": True, "read_back_text": f"Today you sold ₹{s['revenue']:g}. Cash ₹{s['cash_in']:g}. UPI ₹{s['upi_in']:g}. Credit ₹{s['credit_given']:g}. Expenses ₹{s['expenses']:g}."}
        customers = db.query(Customer).filter(Customer.shop_id == shop.id).all()
        debtors = [(c.name, get_customer_balance(db, c.id)) for c in customers]
        debtors = [(n, b) for n, b in debtors if b > 0]
        total_u = sum(b for _, b in debtors)
        top = ", ".join(f"{n} ₹{b:g}" for n, b in sorted(debtors, key=lambda x: -x[1]))
        return {"intent": "query", "valid": True, "read_back_text": f"Kul ₹{total_u:g} udhaar baaki hai: {top or 'koi nahi'}."}

    # Default: sale
    parsed = parse_sale_transcript(text, catalogue)
    for mh in parsed.get("mishears", []):
        db.add(AuditLog(shop_id=shop.id, action="mishear_learned", entity_type="dictionary", entity_id=mh["right"], details=f"{mh['wrong']} -> {mh['right']}"))
    db.commit()
    val = validate_sale_draft(parsed)
    return {"intent": "sale", **val}


@router.post("/dictate/confirm")
def confirm_dictation(req: ConfirmActionRequest, shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    intent = req.intent
    p = req.payload

    if intent == "sale":
        res = commit_sale(db, shop.id, p)
        return {"ok": True, "result": res, "read_back_text": f"Save ho gaya. {res['customer_name']} ka kul udhaar ab ₹{res['balance']:g} hai."}

    if intent == "payment":
        res = commit_repayment(db, shop.id, p["customer_name"], float(p["amount"]), p.get("mode", "cash"), p.get("raw_transcript", ""))
        if "error" in res:
            raise HTTPException(status_code=400, detail=res["error"])
        return {"ok": True, "result": res, "read_back_text": f"Payment save ho gayi. {res['customer_name']} ka baaki udhaar ab ₹{res['balance']:g} hai."}

    if intent == "stock":
        prod = db.query(Product).filter(Product.shop_id == shop.id, func.lower(Product.name) == p["item_name"].lower()).first()
        if prod:
            prod.stock = float(prod.stock or 0) + float(p["qty"])
        else:
            prod = Product(shop_id=shop.id, name=p["item_name"], unit=p.get("unit", "pcs"), stock=float(p["qty"]))
            db.add(prod)
        db.commit()
        db.refresh(prod)
        return {"ok": True, "read_back_text": f"{prod.name} stock updated: ab {prod.stock:g} {prod.unit} available hai."}

    if intent == "expense":
        amt = float(p["amount"])
        mode = p.get("payment_mode", "cash")
        tx = Transaction(
            shop_id=shop.id,
            tx_type="expense",
            title=p.get("title", "Shop Expense"),
            total_amount=amt,
            cash_amount=amt if mode == "cash" else 0.0,
            upi_amount=amt if mode == "upi" else 0.0,
            raw_transcript=p.get("raw_transcript", ""),
        )
        db.add(tx)
        db.commit()
        return {"ok": True, "read_back_text": f"Expense save ho gaya: {tx.title} ₹{tx.total_amount:g}."}

    raise HTTPException(status_code=400, detail=f"Unsupported intent: {intent}")
