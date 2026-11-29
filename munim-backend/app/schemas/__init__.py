from typing import Optional, List, Any
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str = "demo1234"
    full_name: str = "Ramesh Kirana"


class DictateParseRequest(BaseModel):
    transcript: str
    mode: str = "auto"
    typed_chars: int = 0
    voice_chars: int = 0


class ConfirmActionRequest(BaseModel):
    intent: str
    payload: dict[str, Any]


class StockUpdateRequest(BaseModel):
    item_name: str
    qty: float = Field(gt=0)
    unit: str = "pcs"
    price: Optional[float] = None


class PromiseSubmitRequest(BaseModel):
    transcript: str
    confirm: bool = True


class DisputeCreateRequest(BaseModel):
    customer_id: str
    transaction_id: Optional[str] = None
    reason: str


class DisputeResolveRequest(BaseModel):
    resolution_note: str = "Verified and adjusted in ledger"


class TTSRequest(BaseModel):
    text: str
    language: str = "hi-IN"


class STTRequest(BaseModel):
    audio_base64: str
    mime_type: str = "audio/webm"
    language: str = "hi-IN"
