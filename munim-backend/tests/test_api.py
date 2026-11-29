import os
import sys
from pathlib import Path

# Ensure munim-backend/ is on sys.path and use an isolated test DB
BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))
os.environ["DATABASE_URL"] = f"sqlite:///{BACKEND_DIR / 'test_munim.db'}"

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database import engine


@pytest.fixture(scope="module")
def client():
    test_db = BACKEND_DIR / "test_munim.db"
    if test_db.exists():
        test_db.unlink()
    with TestClient(app) as c:
        yield c
    engine.dispose()
    if test_db.exists():
        test_db.unlink()


def test_health_and_auth(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["ok"] is True

    login = client.post("/api/auth/login", json={"email": "ramesh@munim.local"})
    assert login.status_code == 200
    assert "access_token" in login.json()


def test_immutable_ledger_sale_and_repayment(client: TestClient):
    # Initial Raju balance from seed = 260
    custs = client.get("/api/customers").json()
    raju_before = next(c for c in custs if c["name"] == "Raju")["balance"]
    assert raju_before == 260.0

    # Parse sale with self-correction & Cash + UPI + Udhaar
    parsed = client.post("/api/dictate/parse", json={
        "transcript": "Raju ko 2 kilo cheeni, 90... nahi, 95 rupaye, 30 cash, 25 upi, baaki udhaar."
    }).json()
    assert parsed["valid"] is True
    assert parsed["normalized"]["credit"] == 40.0

    # Confirm sale -> appends debit to ledger_entries
    confirm = client.post("/api/dictate/confirm", json={"intent": "sale", "payload": parsed["normalized"]}).json()
    assert confirm["ok"] is True
    assert confirm["result"]["balance"] == 300.0

    # Repayment by voice -> appends credit to ledger_entries
    pay_parse = client.post("/api/dictate/parse", json={"transcript": "Raju ne 100 cash diya"}).json()
    assert pay_parse["valid"] is True
    pay_confirm = client.post("/api/dictate/confirm", json={"intent": "payment", "payload": pay_parse["parsed"]}).json()
    assert pay_confirm["result"]["balance"] == 200.0

    # Ledger entries exist and are auditable
    ledger = client.get("/api/ledger").json()
    assert len(ledger) >= 3


def test_kannada_stock_expense_and_daily_summary(client: TestClient):
    stock_p = client.post("/api/dictate/parse", json={"transcript": "10 kilo rice stock add maadu"}).json()
    assert stock_p["intent"] == "stock"
    assert stock_p["valid"] is True
    client.post("/api/dictate/confirm", json={"intent": "stock", "payload": stock_p["normalized"]})

    inv = client.get("/api/inventory").json()
    rice = next(i for i in inv if i["name"] == "Rice")
    assert rice["stock"] == 13.0  # 3 seed + 10 added

    exp_p = client.post("/api/dictate/parse", json={"transcript": "200 rupaye bijli bill expense cash"}).json()
    assert exp_p["intent"] == "expense"
    client.post("/api/dictate/confirm", json={"intent": "expense", "payload": exp_p["normalized"]})

    summary = client.get("/api/analytics/summary").json()
    assert summary["revenue"] >= 95.0
    assert summary["expenses"] >= 200.0


def test_promise_loop_and_disputes(client: TestClient):
    rem = client.post("/api/dictate/parse", json={"transcript": "Raju ko reminder bhej do"}).json()
    assert rem["valid"] is True
    token = rem["reminder"]["token"]

    sub = client.post(f"/api/promise/{token}", json={"transcript": "Sunday ko 200 de dunga", "confirm": True}).json()
    assert sub["ok"] is True
    assert sub["promise"]["status"] == "pending"

    # Simulate overdue
    over = client.post(f"/api/promises/{sub['promise']['id']}/overdue").json()
    assert over["status"] == "overdue"

    # Open & resolve a dispute
    custs = client.get("/api/customers").json()
    raju_id = next(c for c in custs if c["name"] == "Raju")["id"]
    dsp = client.post("/api/disputes", json={"customer_id": raju_id, "reason": "Charged 2 packets instead of 1"}).json()
    assert dsp["status"] == "open"

    res = client.post(f"/api/disputes/{dsp['id']}/resolve", json={"resolution_note": "Verified on camera"}).json()
    assert res["status"] == "resolved"
