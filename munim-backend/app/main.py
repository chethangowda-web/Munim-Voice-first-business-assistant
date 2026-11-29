from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import Base, engine, SessionLocal
from app.services.accounting import get_or_seed_default_shop
from app.api import auth, customers, transactions, ledger, inventory, promises, disputes, analytics


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        get_or_seed_default_shop(db)
    finally:
        db.close()
    yield


app = FastAPI(title=settings.app_name, version="2.0.0", lifespan=lifespan)

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(customers.router)
app.include_router(transactions.router)
app.include_router(ledger.router)
app.include_router(inventory.router)
app.include_router(promises.router)
app.include_router(disputes.router)
app.include_router(analytics.router)


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "service": "munim-fastapi",
        "database": "postgresql" if "postgresql" in settings.database_url else "sqlite",
        "sarvam_configured": bool(settings.sarvam_api_key),
    }
