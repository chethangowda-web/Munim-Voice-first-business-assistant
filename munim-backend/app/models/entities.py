import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Float, Integer, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from app.database import Base


def new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10]}"


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"
    id = Column(String, primary_key=True, default=lambda: new_id("usr"))
    email = Column(String, unique=True, nullable=False, index=True)
    full_name = Column(String, nullable=False)
    supabase_uid = Column(String, unique=True, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now)


class Shop(Base):
    __tablename__ = "shops"
    id = Column(String, primary_key=True, default=lambda: new_id("shop"))
    owner_id = Column(String, ForeignKey("users.id"), nullable=False)
    name = Column(String, nullable=False, default="Shree Ganesh Kirana Store")
    default_language = Column(String, nullable=False, default="hi-IN")
    created_at = Column(DateTime(timezone=True), default=utc_now)


class Customer(Base):
    __tablename__ = "customers"
    id = Column(String, primary_key=True, default=lambda: new_id("cust"))
    shop_id = Column(String, ForeignKey("shops.id"), nullable=False, index=True)
    name = Column(String, nullable=False, index=True)
    phone = Column(String, default="")
    language = Column(String, default="hi-IN")
    created_at = Column(DateTime(timezone=True), default=utc_now)

    ledger_entries = relationship("LedgerEntry", back_populates="customer")


class Product(Base):
    __tablename__ = "products"
    id = Column(String, primary_key=True, default=lambda: new_id("prod"))
    shop_id = Column(String, ForeignKey("shops.id"), nullable=False, index=True)
    name = Column(String, nullable=False, index=True)
    aliases = Column(Text, default="")  # comma-separated local names
    unit = Column(String, default="pcs")
    price = Column(Float, default=0.0)
    stock = Column(Float, default=0.0)
    low_stock_threshold = Column(Float, default=5.0)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class Transaction(Base):
    __tablename__ = "transactions"
    id = Column(String, primary_key=True, default=lambda: new_id("tx"))
    shop_id = Column(String, ForeignKey("shops.id"), nullable=False, index=True)
    customer_id = Column(String, ForeignKey("customers.id"), nullable=True, index=True)
    tx_type = Column(String, nullable=False, default="sale")  # sale | purchase | expense | repayment
    total_amount = Column(Float, nullable=False)
    cash_amount = Column(Float, default=0.0)
    upi_amount = Column(Float, default=0.0)
    credit_amount = Column(Float, default=0.0)
    title = Column(String, default="")
    raw_transcript = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utc_now)

    items = relationship("TransactionItem", back_populates="transaction", cascade="all, delete-orphan")


class TransactionItem(Base):
    __tablename__ = "transaction_items"
    id = Column(String, primary_key=True, default=lambda: new_id("txi"))
    transaction_id = Column(String, ForeignKey("transactions.id"), nullable=False, index=True)
    product_id = Column(String, ForeignKey("products.id"), nullable=True)
    product_name = Column(String, nullable=False)
    qty = Column(Float, default=1.0)
    unit = Column(String, default="pcs")
    line_total = Column(Float, default=0.0)

    transaction = relationship("Transaction", back_populates="items")


class Payment(Base):
    __tablename__ = "payments"
    id = Column(String, primary_key=True, default=lambda: new_id("pay"))
    shop_id = Column(String, ForeignKey("shops.id"), nullable=False, index=True)
    customer_id = Column(String, ForeignKey("customers.id"), nullable=True)
    transaction_id = Column(String, ForeignKey("transactions.id"), nullable=True)
    mode = Column(String, nullable=False, default="cash")  # cash | upi
    amount = Column(Float, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now)


class LedgerEntry(Base):
    """Immutable accounting ledger: never overwrite balances; append debits/credits/corrections."""
    __tablename__ = "ledger_entries"
    id = Column(String, primary_key=True, default=lambda: new_id("led"))
    shop_id = Column(String, ForeignKey("shops.id"), nullable=False, index=True)
    customer_id = Column(String, ForeignKey("customers.id"), nullable=False, index=True)
    transaction_id = Column(String, ForeignKey("transactions.id"), nullable=True)
    entry_type = Column(String, nullable=False)  # debit (udhaar given) | credit (repayment) | correction
    amount = Column(Float, nullable=False)  # always positive
    note = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utc_now)

    customer = relationship("Customer", back_populates="ledger_entries")


class RepaymentPromise(Base):
    __tablename__ = "repayment_promises"
    id = Column(String, primary_key=True, default=lambda: new_id("prm"))
    shop_id = Column(String, ForeignKey("shops.id"), nullable=False, index=True)
    customer_id = Column(String, ForeignKey("customers.id"), nullable=False, index=True)
    token = Column(String, unique=True, nullable=False, index=True)
    amount = Column(Float, nullable=True)
    due_date = Column(String, nullable=True)  # YYYY-MM-DD
    date_label = Column(String, nullable=True)
    tier = Column(String, default="soft")  # soft | firm | final
    status = Column(String, default="awaiting_customer")  # awaiting_customer | pending | fulfilled | overdue
    raw_transcript = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utc_now)
    responded_at = Column(DateTime(timezone=True), nullable=True)


class Dispute(Base):
    __tablename__ = "disputes"
    id = Column(String, primary_key=True, default=lambda: new_id("dsp"))
    shop_id = Column(String, ForeignKey("shops.id"), nullable=False, index=True)
    customer_id = Column(String, ForeignKey("customers.id"), nullable=False, index=True)
    transaction_id = Column(String, ForeignKey("transactions.id"), nullable=True)
    reason = Column(Text, nullable=False)
    status = Column(String, default="open")  # open | resolved
    resolution_note = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utc_now)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(String, primary_key=True, default=lambda: new_id("aud"))
    shop_id = Column(String, ForeignKey("shops.id"), nullable=False, index=True)
    action = Column(String, nullable=False)  # tx_committed | mishear_learned | dispute_opened | promise_logged
    entity_type = Column(String, nullable=False)
    entity_id = Column(String, nullable=False)
    details = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utc_now)
