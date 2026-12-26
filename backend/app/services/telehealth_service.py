"""Business logic and strict appointment-level RBAC for WebRTC Telehealth & Clinical Chat."""
import json
import os
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole
from app.models.domain import (
    Appointment,
    ConsultationCallEvent,
    ConsultationMessage,
    Doctor,
    Patient,
    VideoConsultationSession,
)
from app.services.serializers import create_id, log_audit


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def format_duration(seconds: Optional[int]) -> str:
    if not seconds or seconds <= 0:
        return "00:00"
    mins, secs = divmod(int(seconds), 60)
    hours, mins = divmod(mins, 60)
    if hours > 0:
        return f"{hours}h {mins:02d}m {secs:02d}s"
    return f"{mins}m {secs:02d}s"


def resolve_appointment_participant(
    db: Session,
    appointment_id: str,
    user: AuthPrincipal,
) -> Tuple[Appointment, str, str, str]:
    """Verify the authenticated user owns this appointment (patient or assigned doctor).

    Returns (appointment, participant_role, actor_name, peer_name).
    Raises HTTPException(404 / 403) when missing or unauthorized.
    """
    appt = db.get(Appointment, appointment_id)
    if not appt:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Appointment not found.",
        )

    patient_id = user.linked_patient_id or user.sub
    is_patient_owner = user.role == UserRole.PATIENT and appt.patient_id == patient_id
    is_doctor_owner = (
        user.role == UserRole.DOCTOR
        and bool(user.linked_doctor_id and str(user.linked_doctor_id).strip())
        and appt.doctor_id == user.linked_doctor_id
    )

    if not is_patient_owner and not is_doctor_owner:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: You are not an authorized participant for this consultation.",
        )

    doc = db.get(Doctor, appt.doctor_id) if appt.doctor_id else None
    pat = db.get(Patient, appt.patient_id) if appt.patient_id else None

    if is_patient_owner:
        actor_name = pat.full_name if pat and pat.full_name else (user.full_name or appt.patient_name or "Patient")
        peer_name = doc.full_name if doc and doc.full_name else "Doctor"
        return appt, "patient", actor_name, peer_name

    actor_name = doc.full_name if doc and doc.full_name else (user.full_name or "Doctor")
    peer_name = pat.full_name if pat and pat.full_name else (appt.patient_name or "Patient")
    return appt, "doctor", actor_name, peer_name


def build_rtc_config(db: Session, appt: Appointment, role: str, peer_name: str) -> Dict[str, Any]:
    stun_raw = os.getenv(
        "WEBRTC_STUN_URLS",
        "stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302",
    )
    ice_servers: List[Dict[str, Any]] = [
        {"urls": url.strip()} for url in stun_raw.split(",") if url.strip()
    ]
    turn_url = os.getenv("WEBRTC_TURN_URL", "").strip()
    if turn_url:
        turn_entry: Dict[str, Any] = {"urls": turn_url}
        turn_user = os.getenv("WEBRTC_TURN_USERNAME", "").strip()
        turn_cred = os.getenv("WEBRTC_TURN_CREDENTIAL", "").strip()
        if turn_user:
            turn_entry["username"] = turn_user
        if turn_cred:
            turn_entry["credential"] = turn_cred
        ice_servers.append(turn_entry)

    session = (
        db.query(VideoConsultationSession)
        .filter(VideoConsultationSession.appointment_id == appt.id)
        .first()
    )
    if session is None and appt.consultation_type == "Video":
        session = VideoConsultationSession(
            id=create_id("vid"),
            appointment_id=appt.id,
            doctor_id=appt.doctor_id,
            patient_id=appt.patient_id,
            provider="webrtc_in_app",
            room_reference=f"hm_room_{(appt.booking_code or appt.id).lower()}_{secrets.token_hex(3)}",
            provider_configured=True,
            status="Scheduled",
        )
        db.add(session)
        db.commit()
        db.refresh(session)

    room_ref = session.room_reference if session else f"hm_room_{appt.id}"
    return {
        "appointmentId": appt.id,
        "sessionId": session.id if session else None,
        "iceServers": ice_servers,
        "signalingPath": f"/ws/consultations/{appt.id}",
        "roomReference": room_ref,
        "participantRole": role,
        "peerName": peer_name,
        "appointmentStatus": appt.status,
        "consultationType": appt.consultation_type,
        "turnConfigured": bool(turn_url),
    }


def _safe_json_loads(raw: Optional[str]) -> Optional[Dict[str, Any]]:
    if not raw:
        return None
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else {"value": parsed}
    except Exception:
        return None


def message_to_dict(row: ConsultationMessage) -> Dict[str, Any]:
    return {
        "id": row.id,
        "appointmentId": row.appointment_id,
        "sessionId": row.session_id,
        "senderUserId": row.sender_user_id,
        "senderRole": row.sender_role,
        "senderName": row.sender_name,
        "messageType": row.message_type,
        "body": row.body or "",
        "payload": _safe_json_loads(row.payload_json),
        "replyToMessageId": row.reply_to_message_id,
        "clientTempId": row.client_temp_id,
        "deliveredAt": row.delivered_at.isoformat() if row.delivered_at else None,
        "readAt": row.read_at.isoformat() if row.read_at else None,
        "createdAt": row.created_at.isoformat() if row.created_at else None,
    }


def create_chat_message(
    db: Session,
    *,
    appt: Appointment,
    user: AuthPrincipal,
    sender_role: str,
    sender_name: str,
    message_type: str = "text",
    body: Optional[str] = None,
    payload: Optional[Dict[str, Any]] = None,
    reply_to_message_id: Optional[str] = None,
    client_temp_id: Optional[str] = None,
    session_id: Optional[str] = None,
    peer_online: bool = False,
) -> Tuple[ConsultationMessage, bool]:
    """Persist a consultation message idempotently on client_temp_id per sender.

    Returns (message_row, created_flag).
    """
    if client_temp_id:
        existing = (
            db.query(ConsultationMessage)
            .filter(
                ConsultationMessage.appointment_id == appt.id,
                ConsultationMessage.sender_user_id == user.sub,
                ConsultationMessage.client_temp_id == client_temp_id,
            )
            .first()
        )
        if existing:
            return existing, False

    if session_id is None:
        sess = (
            db.query(VideoConsultationSession)
            .filter(VideoConsultationSession.appointment_id == appt.id)
            .first()
        )
        session_id = sess.id if sess else None

    clean_body = (body or "").strip() or None
    payload_str = json.dumps(payload) if payload is not None else None
    if message_type == "text" and not clean_body:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Message text cannot be empty.",
        )

    now = utcnow()
    row = ConsultationMessage(
        id=create_id("cmsg"),
        appointment_id=appt.id,
        session_id=session_id,
        sender_user_id=user.sub,
        sender_role=sender_role,
        sender_name=sender_name,
        message_type=message_type,
        body=clean_body,
        payload_json=payload_str,
        reply_to_message_id=reply_to_message_id,
        client_temp_id=client_temp_id,
        delivered_at=now if peer_online else None,
        read_at=None,
        created_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row, True


def list_messages(
    db: Session,
    *,
    appointment_id: str,
    viewer_user_id: str,
    limit: int = 100,
    before: Optional[str] = None,
) -> Tuple[List[Dict[str, Any]], int]:
    q = db.query(ConsultationMessage).filter(ConsultationMessage.appointment_id == appointment_id)
    if before:
        try:
            cutoff = datetime.fromisoformat(before.replace("Z", "+00:00"))
            q = q.filter(ConsultationMessage.created_at < cutoff)
        except ValueError:
            pass
    rows = q.order_by(ConsultationMessage.created_at.desc()).limit(max(1, min(limit, 200))).all()
    rows.reverse()

    unread_count = (
        db.query(ConsultationMessage)
        .filter(
            ConsultationMessage.appointment_id == appointment_id,
            ConsultationMessage.sender_user_id != viewer_user_id,
            ConsultationMessage.sender_role != "system",
            ConsultationMessage.read_at.is_(None),
        )
        .count()
    )
    return [message_to_dict(r) for r in rows], unread_count


def mark_messages_read(
    db: Session,
    *,
    appointment_id: str,
    reader_user_id: str,
    up_to_message_id: Optional[str] = None,
) -> Tuple[int, str, List[str]]:
    q = db.query(ConsultationMessage).filter(
        ConsultationMessage.appointment_id == appointment_id,
        ConsultationMessage.sender_user_id != reader_user_id,
        ConsultationMessage.sender_role != "system",
        ConsultationMessage.read_at.is_(None),
    )
    if up_to_message_id:
        pivot = db.get(ConsultationMessage, up_to_message_id)
        if pivot and pivot.appointment_id == appointment_id:
            q = q.filter(ConsultationMessage.created_at <= pivot.created_at)

    targets = q.all()
    now = utcnow()
    ids: List[str] = []
    for msg in targets:
        if msg.delivered_at is None:
            msg.delivered_at = now
        msg.read_at = now
        ids.append(msg.id)
    if ids:
        db.commit()
    return len(ids), now.isoformat(), ids


def get_unread_summary(db: Session, user: AuthPrincipal) -> Dict[str, Any]:
    if user.role == UserRole.PATIENT:
        patient_id = user.linked_patient_id or user.sub
        appt_ids = [
            row[0]
            for row in db.query(Appointment.id).filter(Appointment.patient_id == patient_id).all()
        ]
    elif user.role == UserRole.DOCTOR and user.linked_doctor_id:
        appt_ids = [
            row[0]
            for row in db.query(Appointment.id).filter(Appointment.doctor_id == user.linked_doctor_id).all()
        ]
    else:
        return {"totalUnread": 0, "byAppointment": {}}

    if not appt_ids:
        return {"totalUnread": 0, "byAppointment": {}}

    unread_rows = (
        db.query(ConsultationMessage.appointment_id)
        .filter(
            ConsultationMessage.appointment_id.in_(appt_ids),
            ConsultationMessage.sender_user_id != user.sub,
            ConsultationMessage.sender_role != "system",
            ConsultationMessage.read_at.is_(None),
        )
        .all()
    )
    by_appt: Dict[str, int] = {}
    for (aid,) in unread_rows:
        by_appt[aid] = by_appt.get(aid, 0) + 1
    return {
        "totalUnread": sum(by_appt.values()),
        "byAppointment": by_appt,
    }


def record_call_event(
    db: Session,
    *,
    appt: Appointment,
    user: AuthPrincipal,
    actor_role: str,
    actor_name: str,
    event_type: str,
    duration_seconds: Optional[int] = None,
    metadata: Optional[Dict[str, Any]] = None,
    session_id: Optional[str] = None,
    append_system_message: bool = True,
) -> Tuple[ConsultationCallEvent, Optional[ConsultationMessage]]:
    sess = db.get(VideoConsultationSession, session_id) if session_id else (
        db.query(VideoConsultationSession)
        .filter(VideoConsultationSession.appointment_id == appt.id)
        .first()
    )
    now = utcnow()
    if sess:
        if event_type in {"joined", "connected"} and sess.status not in {"Active", "Ended"}:
            sess.status = "Active"
            sess.provider = "webrtc_in_app"
            sess.provider_configured = True
            if not sess.started_at:
                sess.started_at = now
        elif event_type == "ended":
            sess.status = "Ended"
            sess.ended_at = now

    evt = ConsultationCallEvent(
        id=create_id("cevt"),
        appointment_id=appt.id,
        session_id=sess.id if sess else None,
        actor_user_id=user.sub,
        actor_role=actor_role,
        event_type=event_type,
        duration_seconds=duration_seconds,
        metadata_json=json.dumps(metadata) if metadata is not None else None,
        created_at=now,
    )
    db.add(evt)

    sys_msg: Optional[ConsultationMessage] = None
    if append_system_message and event_type in {"connected", "ended"}:
        label = (
            "Video consultation connected"
            if event_type == "connected"
            else f"Video consultation ended • {format_duration(duration_seconds)}"
            if duration_seconds
            else "Video consultation ended"
        )
        sys_msg = ConsultationMessage(
            id=create_id("cmsg"),
            appointment_id=appt.id,
            session_id=sess.id if sess else None,
            sender_user_id=user.sub,
            sender_role="system",
            sender_name="MediConnect Telehealth",
            message_type="call_event",
            body=label,
            payload_json=json.dumps(
                {
                    "eventType": event_type,
                    "durationSeconds": duration_seconds,
                    "actorRole": actor_role,
                    "actorName": actor_name,
                }
            ),
            created_at=now,
        )
        db.add(sys_msg)

    log_audit(
        db,
        "video_consultation",
        sess.id if sess else appt.id,
        user.sub,
        user.role.value,
        f"CALL_EVENT_{event_type.upper()}",
        {"durationSeconds": duration_seconds},
    )
    db.commit()
    db.refresh(evt)
    if sys_msg is not None:
        db.refresh(sys_msg)
    return evt, sys_msg
