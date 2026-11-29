from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session
import httpx
import jwt
from app.config import settings
from app.database import get_db
from app.models import User, Shop
from app.schemas import LoginRequest
from app.services.accounting import get_or_seed_default_shop

router = APIRouter(prefix="/api/auth", tags=["auth"])


def get_current_shop(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> Shop:
    """Verify Supabase JWT if configured; otherwise return seeded default shop for demo."""
    if authorization and authorization.startswith("Bearer ") and settings.supabase_jwt_secret:
        token = authorization.split(" ", 1)[1]
        try:
            payload = jwt.decode(token, settings.supabase_jwt_secret, algorithms=["HS256"], audience="authenticated")
            sub = payload.get("sub")
            user = db.query(User).filter(User.supabase_uid == sub).first()
            if user:
                shop = db.query(Shop).filter(Shop.owner_id == user.id).first()
                if shop:
                    return shop
        except jwt.PyJWTError as exc:
            raise HTTPException(status_code=401, detail=f"Invalid Supabase token: {exc}")
    return get_or_seed_default_shop(db)


@router.post("/login")
async def login(req: LoginRequest, db: Session = Depends(get_db)):
    if settings.supabase_url and settings.supabase_anon_key:
        async with httpx.AsyncClient(timeout=10.0) as client:
            res = await client.post(
                f"{settings.supabase_url}/auth/v1/token?grant_type=password",
                headers={"apikey": settings.supabase_anon_key, "Content-Type": "application/json"},
                json={"email": req.email, "password": req.password},
            )
            if res.status_code == 200:
                return res.json()

    # Local/demo shopkeeper session fallback
    shop = get_or_seed_default_shop(db)
    user = db.query(User).filter(User.id == shop.owner_id).first()
    return {
        "access_token": "demo-shopkeeper-token",
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name},
        "shop": {"id": shop.id, "name": shop.name, "default_language": shop.default_language},
    }


@router.get("/me")
def me(shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == shop.owner_id).first()
    return {
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name} if user else None,
        "shop": {"id": shop.id, "name": shop.name, "default_language": shop.default_language},
    }
