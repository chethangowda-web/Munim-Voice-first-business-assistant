from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db
from app.models import Shop
from app.schemas import TTSRequest, STTRequest
from app.api.auth import get_current_shop
from app.services.accounting import get_daily_summary
from app.services.voice import SARVAM_LANGUAGES, sarvam_tts, sarvam_stt

router = APIRouter(prefix="/api", tags=["analytics"])


@router.get("/analytics/summary")
def daily_summary(shop: Shop = Depends(get_current_shop), db: Session = Depends(get_db)):
    return get_daily_summary(db, shop.id)


@router.get("/sarvam/status")
def sarvam_status():
    return {"configured": bool(settings.sarvam_api_key), "languages": SARVAM_LANGUAGES}


@router.post("/sarvam/tts")
async def tts(req: TTSRequest, shop: Shop = Depends(get_current_shop)):
    try:
        return await sarvam_tts(req.text, req.language or shop.default_language)
    except Exception as exc:
        return {"fallback": True, "error": str(exc)}


@router.post("/sarvam/stt")
async def stt(req: STTRequest, shop: Shop = Depends(get_current_shop)):
    if not req.audio_base64:
        raise HTTPException(status_code=400, detail="audio_base64 is required")
    try:
        return await sarvam_stt(req.audio_base64, req.mime_type, req.language or shop.default_language)
    except Exception as exc:
        return {"fallback": True, "error": str(exc)}
