from datetime import date, datetime, timezone
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.models import (
    User,
    Shop,
    Customer,
    Product,
    Transaction,
    TransactionItem,
    Payment,
    LedgerEntry,
    RepaymentPromise,
    AuditLog,
)


def get_or_seed_default_shop(db: Session) -> Shop:
    shop = db.query(Shop).first()
    if shop:
        return shop

    owner = User(email="ramesh@munim.local", full_name="Ramesh Kirana")
    db.add(owner)
    db.flush()

    shop = Shop(owner_id=owner.id, name="Shree Ganesh Kirana Store", default_language="hi-IN")
    db.add(shop)
    db.flush()

    products = [
        Product(shop_id=shop.id, name="Cheeni", aliases="sugar,chini", unit="kilo", price=45, stock=18, low_stock_threshold=5),
        Product(shop_id=shop.id, name="Parle-G", aliases="parle,parle g", unit="packet", price=10, stock=4, low_stock_threshold=5),
        Product(shop_id=shop.id, name="Monaco", aliases="monaco biscuit", unit="packet", price=20, stock=14, low_stock_threshold=5),
        Product(shop_id=shop.id, name="Tata Salt", aliases="namak,salt", unit="kilo", price=28, stock=12, low_stock_threshold=4),
        Product(shop_id=shop.id, name="Atta", aliases="aata,flour", unit="kilo", price=40, stock=25, low_stock_threshold=5),
        Product(shop_id=shop.id, name="Rice", aliases="akki,chawal", unit="kilo", price=55, stock=3, low_stock_threshold=5),
    ]
    db.add_all(products)

    raju = Customer(shop_id=shop.id, name="Raju", phone="9876543210", language="hi-IN")
    suresh = Customer(shop_id=shop.id, name="Suresh", phone="9876500001", language="hi-IN")
    meena = Customer(shop_id=shop.id, name="Meena", phone="9876500002", language="kn-IN")
    db.add_all([raju, suresh, meena])
    db.flush()

    # Seed immutable transactions + ledger_entries
    tx1 = Transaction(
        shop_id=shop.id, customer_id=raju.id, tx_type="sale",
        total_amount=260, cash_amount=0, upi_amount=0, credit_amount=260,
        raw_transcript="Raju ko 5 kilo atta, 260 rupaye udhaar.",
    )
    tx2 = Transaction(
        shop_id=shop.id, customer_id=suresh.id, tx_type="sale",
        total_amount=250, cash_amount=60, upi_amount=40, credit_amount=150,
        raw_transcript="Suresh ko 2 kilo Tata Salt, 250 rupaye, 60 cash, 40 upi, baaki udhaar.",
    )
    exp1 = Transaction(
        shop_id=shop.id, tx_type="expense", title="Milk & Delivery Auto",
        total_amount=120, cash_amount=120, upi_amount=0, credit_amount=0,
        raw_transcript="120 rupaye auto delivery expense cash",
    )
    db.add_all([tx1, tx2, exp1])
    db.flush()

    db.add_all([
        LedgerEntry(shop_id=shop.id, customer_id=raju.id, transaction_id=tx1.id, entry_type="debit", amount=260, note="5 kilo Atta udhaar"),
        LedgerEntry(shop_id=shop.id, customer_id=suresh.id, transaction_id=tx2.id, entry_type="debit", amount=150, note="2 kilo Tata Salt udhaar"),
        LedgerEntry(shop_id=shop.id, customer_id=meena.id, entry_type="debit", amount=85, note="Opening kirana udhaar"),
        Payment(shop_id=shop.id, customer_id=suresh.id, transaction_id=tx2.id, mode="cash", amount=60),
        Payment(shop_id=shop.id, customer_id=suresh.id, transaction_id=tx2.id, mode="upi", amount=40),
        AuditLog(shop_id=shop.id, action="shop_seeded", entity_type="shop", entity_id=shop.id, details="Initial Munim demo ledger seeded"),
    ])

    db.commit()
    db.refresh(shop)
    return shop


def get_customer_balance(db: Session, customer_id: str) -> float:
    """Compute balance strictly from immutable ledger_entries (debits - credits)."""
    debits = (
        db.query(func.coalesce(func.sum(LedgerEntry.amount), 0.0))
        .filter(LedgerEntry.customer_id == customer_id, LedgerEntry.entry_type == "debit")
        .scalar()
    )
    credits = (
        db.query(func.coalesce(func.sum(LedgerEntry.amount), 0.0))
        .filter(LedgerEntry.customer_id == customer_id, LedgerEntry.entry_type == "credit")
        .scalar()
    )
    return round(float(debits) - float(credits), 2)


def commit_sale(db: Session, shop_id: str, normalized: dict) -> dict:
    cname = normalized["customer_name"]
    customer = (
        db.query(Customer)
        .filter(Customer.shop_id == shop_id, func.lower(Customer.name) == cname.lower())
        .first()
    )
    if not customer:
        customer = Customer(shop_id=shop_id, name=cname, language="hi-IN")
        db.add(customer)
        db.flush()

    tx = Transaction(
        shop_id=shop_id,
        customer_id=customer.id,
        tx_type="sale",
        total_amount=normalized["total"],
        cash_amount=normalized["cash"],
        upi_amount=normalized["upi"],
        credit_amount=normalized["credit"],
        raw_transcript=normalized.get("raw_transcript", ""),
    )
    db.add(tx)
    db.flush()

    for item in normalized.get("items", []):
        prod = (
            db.query(Product)
            .filter(Product.shop_id == shop_id, func.lower(Product.name) == item["name"].lower())
            .first()
        )
        if not prod:
            prod = Product(shop_id=shop_id, name=item["name"], unit=item.get("unit", "pcs"), stock=0.0)
            db.add(prod)
            db.flush()
        else:
            prod.stock = max(0.0, float(prod.stock or 0.0) - float(item.get("qty") or 1.0))

        db.add(TransactionItem(
            transaction_id=tx.id,
            product_id=prod.id,
            product_name=prod.name,
            qty=float(item.get("qty") or 1.0),
            unit=item.get("unit") or prod.unit,
        ))

    if normalized["cash"] > 0:
        db.add(Payment(shop_id=shop_id, customer_id=customer.id, transaction_id=tx.id, mode="cash", amount=normalized["cash"]))
    if normalized["upi"] > 0:
        db.add(Payment(shop_id=shop_id, customer_id=customer.id, transaction_id=tx.id, mode="upi", amount=normalized["upi"]))
    if normalized["credit"] > 0:
        db.add(LedgerEntry(
            shop_id=shop_id,
            customer_id=customer.id,
            transaction_id=tx.id,
            entry_type="debit",
            amount=normalized["credit"],
            note=normalized.get("raw_transcript", "Sale udhaar"),
        ))

    db.add(AuditLog(
        shop_id=shop_id,
        action="sale_committed",
        entity_type="transaction",
        entity_id=tx.id,
        details=f"Total ₹{tx.total_amount:g} (Cash ₹{tx.cash_amount:g}, UPI ₹{tx.upi_amount:g}, Udhaar ₹{tx.credit_amount:g})",
    ))
    db.commit()
    return {"transaction_id": tx.id, "customer_name": customer.name, "balance": get_customer_balance(db, customer.id)}


def commit_repayment(db: Session, shop_id: str, customer_name: str, amount: float, mode: str = "cash", raw_transcript: str = "") -> dict:
    customer = (
        db.query(Customer)
        .filter(Customer.shop_id == shop_id, func.lower(Customer.name) == customer_name.lower())
        .first()
    )
    if not customer:
        return {"error": f'Customer "{customer_name}" not found.'}

    tx = Transaction(
        shop_id=shop_id,
        customer_id=customer.id,
        tx_type="repayment",
        total_amount=amount,
        cash_amount=amount if mode == "cash" else 0.0,
        upi_amount=amount if mode == "upi" else 0.0,
        credit_amount=0.0,
        raw_transcript=raw_transcript,
    )
    db.add(tx)
    db.flush()

    db.add(Payment(shop_id=shop_id, customer_id=customer.id, transaction_id=tx.id, mode=mode, amount=amount))
    db.add(LedgerEntry(
        shop_id=shop_id,
        customer_id=customer.id,
        transaction_id=tx.id,
        entry_type="credit",
        amount=amount,
        note=raw_transcript or f"Repayment via {mode}",
    ))

    active_promise = (
        db.query(RepaymentPromise)
        .filter(RepaymentPromise.customer_id == customer.id, RepaymentPromise.status.in_(["pending", "overdue", "awaiting_customer"]))
        .order_by(RepaymentPromise.created_at.desc())
        .first()
    )
    if active_promise:
        active_promise.status = "fulfilled"

    db.add(AuditLog(shop_id=shop_id, action="repayment_recorded", entity_type="customer", entity_id=customer.id, details=f"₹{amount:g} via {mode}"))
    db.commit()
    return {"customer_name": customer.name, "balance": get_customer_balance(db, customer.id)}


def get_daily_summary(db: Session, shop_id: str) -> dict:
    today_str = date.today().isoformat()
    txs = db.query(Transaction).filter(Transaction.shop_id == shop_id).all()
    today_sales = [t for t in txs if t.tx_type == "sale" and t.created_at.date().isoformat() == today_str]
    today_repayments = [t for t in txs if t.tx_type == "repayment" and t.created_at.date().isoformat() == today_str]
    today_expenses = [t for t in txs if t.tx_type == "expense" and t.created_at.date().isoformat() == today_str]

    revenue = sum(t.total_amount for t in today_sales)
    cash_in = sum(t.cash_amount for t in today_sales) + sum(t.cash_amount for t in today_repayments)
    upi_in = sum(t.upi_amount for t in today_sales) + sum(t.upi_amount for t in today_repayments)
    credit_given = sum(t.credit_amount for t in today_sales)
    expenses = sum(t.total_amount for t in today_expenses)
    cash_expenses = sum(t.cash_amount for t in today_expenses)

    return {
        "revenue": round(revenue, 2),
        "cash_in": round(cash_in, 2),
        "upi_in": round(upi_in, 2),
        "credit_given": round(credit_given, 2),
        "expenses": round(expenses, 2),
        "net_cash_balance": round(cash_in - cash_expenses, 2),
        "tx_count": len(today_sales),
    }
