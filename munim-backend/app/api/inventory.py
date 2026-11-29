from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Product, Shop, AuditLog
from app.schemas import StockUpdateRequest
from app.api.auth import get_current_shop

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


@router.get("")
def list_inventory(shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    products = db.query(Product).filter(Product.shop_id == shop.id).all()
    return [
        {
            "id": p.id,
            "name": p.name,
            "unit": p.unit,
            "price": p.price,
            "stock": p.stock,
            "low_stock_threshold": p.low_stock_threshold,
            "is_low_stock": float(p.stock or 0) <= float(p.low_stock_threshold or 5),
        }
        for p in products
    ]


@router.post("/add")
def add_stock(req: StockUpdateRequest, shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    prod = (
        db.query(Product)
        .filter(Product.shop_id == shop.id, func.lower(Product.name) == req.item_name.lower())
        .first()
    )
    if prod:
        prod.stock = float(prod.stock or 0) + req.qty
        if req.price is not None:
            prod.price = req.price
    else:
        prod = Product(
            shop_id=shop.id,
            name=req.item_name,
            unit=req.unit,
            price=req.price or 0.0,
            stock=req.qty,
        )
        db.add(prod)
        db.flush()

    db.add(AuditLog(
        shop_id=shop.id,
        action="stock_added",
        entity_type="product",
        entity_id=prod.id,
        details=f"+{req.qty:g} {prod.unit} {prod.name}",
    ))
    db.commit()
    db.refresh(prod)
    return {"id": prod.id, "name": prod.name, "stock": prod.stock, "unit": prod.unit}
