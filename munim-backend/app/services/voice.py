import base64
import httpx
from app.config import settings

SARVAM_LANGUAGES = [
    {"code": "hi-IN", "label": "Hindi / Hinglish (hi-IN)"},
    {"code": "kn-IN", "label": "Kannada (kn-IN)"},
    {"code": "ta-IN", "label": "Tamil (ta-IN)"},
    {"code": "te-IN", "label": "Telugu (te-IN)"},
    {"code": "bn-IN", "label": "Bengali (bn-IN)"},
    {"code": "mr-IN", "label": "Marathi (mr-IN)"},
    {"code": "gu-IN", "label": "Gujarati (gu-IN)"},
    {"code": "ml-IN", "label": "Malayalam (ml-IN)"},
    {"code": "pa-IN", "label": "Punjabi (pa-IN)"},
    {"code": "od-IN", "label": "Odia (od-IN)"},
    {"code": "en-IN", "label": "Indian English (en-IN)"},
]


def normalize_lang(lang: str | None) -> str:
    valid = {l["code"] for l in SARVAM_LANGUAGES}
    if lang in valid:
        return lang
    return "hi-IN"


async def sarvam_translate(text: str, target_language: str = "hi-IN", source_language: str = "en-IN") -> str:
    if not settings.sarvam_api_key:
        return text
    target_code = normalize_lang(target_language)
    if target_code in ("en-IN", "hi-IN"):
        return text
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            res = await client.post(
                "https://api.sarvam.ai/translate",
                headers={"api-subscription-key": settings.sarvam_api_key, "Content-Type": "application/json"},
                json={"input": text[:500], "source_language_code": source_language, "target_language_code": target_code},
            )
            if res.status_code == 200:
                return res.json().get("translated_text") or text
    except Exception:
        pass
    return text


async def sarvam_tts(text: str, language: str = "hi-IN") -> dict:
    if not settings.sarvam_api_key:
        return {"fallback": True, "reason": "SARVAM_API_KEY not configured"}
    target_code = normalize_lang(language)
    spoken_text = await sarvam_translate(text, target_code)

    async with httpx.AsyncClient(timeout=20.0) as client:
        res = await client.post(
            "https://api.sarvam.ai/text-to-speech",
            headers={"api-subscription-key": settings.sarvam_api_key, "Content-Type": "application/json"},
            json={"text": spoken_text[:500], "target_language_code": target_code, "model": "bulbul:v3"},
        )
        res.raise_for_status()
        data = res.json()
        audio_b64 = (data.get("audios") or [None])[0]
        if not audio_b64:
            return {"fallback": True, "reason": "Empty audio"}
        return {"fallback": False, "audio_base64": audio_b64, "language": target_code, "translated_text": spoken_text}


async def sarvam_stt(audio_base64: str, mime_type: str = "audio/webm", language: str = "hi-IN") -> dict:
    if not settings.sarvam_api_key:
        return {"fallback": True, "reason": "SARVAM_API_KEY not configured"}
    lang_code = normalize_lang(language)
    raw_bytes = base64.b64decode(audio_base64)
    ext = "wav" if "wav" in mime_type else "m4a" if "mp4" in mime_type else "webm"

    async with httpx.AsyncClient(timeout=25.0) as client:
        res = await client.post(
            "https://api.sarvam.ai/speech-to-text",
            headers={"api-subscription-key": settings.sarvam_api_key},
            files={"file": (f"dictation.{ext}", raw_bytes, mime_type)},
            data={"model": "saaras:v4", "language_code": lang_code, "mode": "codemix"},
        )
        res.raise_for_status()
        data = res.json()
        return {"fallback": False, "transcript": data.get("transcript", ""), "language_code": lang_code}
