"""MedMini Phase 1 API router: modular .md KB index, grounded chat, and ₹0-first TTS."""
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field

from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.core.rate_limit import limiter
from app.services.medmini_kb_service import answer_medmini_chat, get_kb_index_payload
from app.services.medmini_tts_service import synthesize_speech

router = APIRouter(prefix="/medmini", tags=["MedMini Assistant"])


class MedminiChatRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=600)
    screen: str = Field(default="Home", max_length=80)
    language: str = Field(default="en-IN", max_length=20)
    contextSummary: Optional[Dict[str, Any]] = None


class MedminiTtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=500)
    language: str = Field(default="en-IN", max_length=20)


@router.get("/kb-index")
def get_medmini_kb_index():
    return get_kb_index_payload()


@router.post("/chat")
async def medmini_chat(
    payload: MedminiChatRequest,
    _user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
):
    return await answer_medmini_chat(
        query=payload.query,
        screen=payload.screen,
        language=payload.language,
        context_summary=payload.contextSummary,
    )


@router.post("/tts")
@limiter.limit("30/minute")
async def medmini_tts(
    request: Request,
    payload: MedminiTtsRequest,
    _user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
):
    result = await synthesize_speech(
        text=payload.text,
        language=payload.language,
    )
    if result.get("fallbackToLocal"):
        return {"fallbackToLocal": True, "provider": "local"}
    audio_bytes = result["audio"]
    assert isinstance(audio_bytes, (bytes, bytearray))
    return Response(
        content=bytes(audio_bytes),
        media_type="audio/mpeg",
        headers={
            "Cache-Control": "no-store",
            "X-Medmini-TTS-Provider": str(result.get("provider", "edge")),
            "X-Medmini-TTS-Cache": "HIT" if result.get("cached") else "MISS",
        },
    )
