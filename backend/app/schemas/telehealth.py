"""Pydantic v2 schemas for WebRTC Telehealth & Doctor–Patient Clinical Chat."""
from typing import Any, Dict, Literal, Optional

from pydantic import BaseModel, Field

MessageType = Literal[
    "text",
    "vitals_card",
    "visit_brief_card",
    "clinical_note",
    "attachment",
    "call_event",
]

CallEventType = Literal[
    "joined",
    "connected",
    "reconnected",
    "media_toggled",
    "ended",
]


class ChatMessageCreateRequest(BaseModel):
    messageType: MessageType = "text"
    body: Optional[str] = Field(default=None, max_length=4000)
    payload: Optional[Dict[str, Any]] = None
    replyToMessageId: Optional[str] = Field(default=None, max_length=64)
    clientTempId: Optional[str] = Field(default=None, max_length=64)
    sessionId: Optional[str] = Field(default=None, max_length=64)


class ChatReadRequest(BaseModel):
    upToMessageId: Optional[str] = Field(default=None, max_length=64)


class CallEventCreateRequest(BaseModel):
    eventType: CallEventType
    durationSeconds: Optional[int] = Field(default=None, ge=0, le=86400)
    metadata: Optional[Dict[str, Any]] = None
    sessionId: Optional[str] = Field(default=None, max_length=64)
    appendSystemMessage: bool = True
