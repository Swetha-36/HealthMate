"""REST router for WebRTC Telehealth RTC config, persistent Clinical Chat, and Call Events."""
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.db.session import get_db
from app.schemas.telehealth import (
    CallEventCreateRequest,
    ChatMessageCreateRequest,
    ChatReadRequest,
)
from app.services.telehealth_service import (
    build_rtc_config,
    create_chat_message,
    get_unread_summary,
    list_messages,
    mark_messages_read,
    message_to_dict,
    record_call_event,
    resolve_appointment_participant,
)
from app.websocket.manager import consultation_manager

router = APIRouter(prefix="/consultations", tags=["Telehealth WebRTC & Clinical Chat"])


@router.get("/unread-summary")
def read_unread_summary(
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    return get_unread_summary(db, user)


@router.get("/{appointment_id}/rtc-config")
def get_consultation_rtc_config(
    appointment_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    appt, role, _actor_name, peer_name = resolve_appointment_participant(db, appointment_id, user)
    return build_rtc_config(db, appt, role, peer_name)


@router.get("/{appointment_id}/messages")
async def get_consultation_messages(
    appointment_id: str,
    limit: int = Query(default=100, ge=1, le=200),
    before: Optional[str] = Query(default=None),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    _appt, role, _actor_name, peer_name = resolve_appointment_participant(db, appointment_id, user)
    messages, unread_count = list_messages(
        db,
        appointment_id=appointment_id,
        viewer_user_id=user.sub,
        limit=limit,
        before=before,
    )
    room_state = await consultation_manager.get_state(appointment_id, exclude_user_id=user.sub)
    return {
        "appointmentId": appointment_id,
        "participantRole": role,
        "peerName": peer_name,
        "messages": messages,
        "unreadCount": unread_count,
        "peerOnline": bool(room_state.get("peerOnline")),
        "peerInCall": bool(room_state.get("peerInCall")),
    }


@router.post("/{appointment_id}/messages", status_code=status.HTTP_201_CREATED)
async def post_consultation_message(
    appointment_id: str,
    payload: ChatMessageCreateRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    appt, role, actor_name, _peer_name = resolve_appointment_participant(db, appointment_id, user)
    peer_online = await consultation_manager.is_peer_online(appointment_id, user.sub)
    row, created = create_chat_message(
        db,
        appt=appt,
        user=user,
        sender_role=role,
        sender_name=actor_name,
        message_type=payload.messageType,
        body=payload.body,
        payload=payload.payload,
        reply_to_message_id=payload.replyToMessageId,
        client_temp_id=payload.clientTempId,
        session_id=payload.sessionId,
        peer_online=peer_online,
    )
    msg_dict = message_to_dict(row)
    if created:
        await consultation_manager.broadcast_room(appointment_id, "chat.message", msg_dict)
    return {"message": msg_dict, "duplicate": not created}


@router.post("/{appointment_id}/messages/read")
async def post_consultation_read(
    appointment_id: str,
    payload: ChatReadRequest = ChatReadRequest(),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    _appt, role, _actor_name, _peer_name = resolve_appointment_participant(db, appointment_id, user)
    updated_count, read_at, ids = mark_messages_read(
        db,
        appointment_id=appointment_id,
        reader_user_id=user.sub,
        up_to_message_id=payload.upToMessageId,
    )
    if updated_count > 0:
        await consultation_manager.broadcast_room(
            appointment_id,
            "chat.read",
            {
                "appointmentId": appointment_id,
                "readerRole": role,
                "readAt": read_at,
                "messageIds": ids,
                "updatedCount": updated_count,
            },
        )
    return {"updatedCount": updated_count, "readAt": read_at, "messageIds": ids}


@router.post("/{appointment_id}/call-events", status_code=status.HTTP_201_CREATED)
async def post_consultation_call_event(
    appointment_id: str,
    payload: CallEventCreateRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    appt, role, actor_name, _peer_name = resolve_appointment_participant(db, appointment_id, user)
    evt, sys_msg = record_call_event(
        db,
        appt=appt,
        user=user,
        actor_role=role,
        actor_name=actor_name,
        event_type=payload.eventType,
        duration_seconds=payload.durationSeconds,
        metadata=payload.metadata,
        session_id=payload.sessionId,
        append_system_message=payload.appendSystemMessage,
    )
    sys_dict = message_to_dict(sys_msg) if sys_msg else None
    if sys_dict:
        await consultation_manager.broadcast_room(appointment_id, "chat.message", sys_dict)
    return {
        "event": {
            "id": evt.id,
            "appointmentId": evt.appointment_id,
            "sessionId": evt.session_id,
            "actorRole": evt.actor_role,
            "eventType": evt.event_type,
            "durationSeconds": evt.duration_seconds,
            "createdAt": evt.created_at.isoformat() if evt.created_at else None,
        },
        "systemMessage": sys_dict,
    }
