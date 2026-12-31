"""MedMini Phase 1 API router: modular .md KB index, grounded chat, and ₹0-first TTS."""

import re
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.services.medmini_kb_service import answer_medmini_chat, get_kb_index_payload
from app.services.medmini_tts_service import synthesize_speech
from app.services.privacy import allowed, recipient, record

router = APIRouter(prefix="/medmini", tags=["MedMini Assistant"])


def external(db: Session, user: AuthPrincipal, purpose: str, text: str) -> bool:
    # Stay local for obvious identifiers even when the optional vendor is enabled.
    if re.search(r"@|https?://|(?:\d[ .+()-]*){7,}|\b(?:abha|aadhaar|address|patient id)\b", text, re.I):
        return False
    if not allowed(db, user.sub, user.linked_patient_id, purpose):
        return False
    record(db, user.sub, user.sub, "AUTHORIZED_ATTEMPT", purpose, recipient(purpose))
    db.commit()
    return True


class MedminiChatRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=600)
    screen: str = Field(default="Home", max_length=80)
    language: str = Field(default="en-IN", pattern=r"^[a-zA-Z]{2,3}(-[a-zA-Z]{2})?$")
    contextSummary: Optional[Dict[str, Any]] = None


class MedminiTtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=500)
    language: str = Field(default="en-IN", pattern=r"^[a-zA-Z]{2,3}(-[a-zA-Z]{2})?$")


@router.get("/kb-index")
def get_medmini_kb_index():
    return get_kb_index_payload()


@router.post("/chat")
async def medmini_chat(
    payload: MedminiChatRequest,
    _user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return await answer_medmini_chat(
        query=payload.query,
        external=external(db, _user, "ai_chat", payload.query),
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
    db: Session = Depends(get_db),
):
    if not external(db, _user, "voice", payload.text):
        return {"fallbackToLocal": True, "provider": "local"}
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
