"""FastAPI WebSocket channels for live emergency state, ambulance tracking & telehealth."""
import json
import time
from collections import deque

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session

from app.core.dependencies import UserRole, authenticate_websocket
from app.db.session import get_db
from app.models.domain import Ambulance, EmergencyRequest
from app.services.emergency_service import build_tracking_snapshot
from app.services.serializers import hydrate_ambulance
from app.services.telehealth_service import (
    create_chat_message,
    mark_messages_read,
    message_to_dict,
    resolve_appointment_participant,
)
from app.websocket.manager import consultation_manager, ws_manager

router = APIRouter(tags=["WebSockets Live Tracking"])

MAX_WS_FRAME_BYTES = 65536
WS_RATE_WINDOW_SECONDS = 10.0
WS_RATE_MAX_FRAMES = 60


async def receive_authorized(ws:WebSocket)->str:
    import asyncio
    while True:
        try:
            message=await asyncio.wait_for(ws.receive_text(),timeout=30)
        except asyncio.TimeoutError:
            message=None
        if not ws.state.authorized():
            await ws.close(code=4403)
            raise WebSocketDisconnect(4403)
        if message is not None:
            return message


def guard(ws:WebSocket,db:Session,kind:str,key:str)->None:
    bind=db.get_bind()
    def allowed_now()->bool:
        try:
            with Session(bind) as fresh:
                actor=authenticate_websocket(ws,db=fresh)
                if kind=="consultation":
                    appt,*_=resolve_appointment_participant(fresh,key,actor)
                    return appt.status=="Upcoming"
                if kind=="hospital":
                    return actor.role==UserRole.HOSPITAL_ADMIN and actor.linked_hospital_id==key
                if kind=="emergency":
                    sos=fresh.get(EmergencyRequest,key)
                    if not sos:
                        return False
                    return ((actor.role==UserRole.PATIENT and actor.linked_patient_id==sos.patient_id)
                            or (actor.role==UserRole.HOSPITAL_ADMIN and actor.linked_hospital_id==sos.assigned_hospital_id)
                            or (actor.role==UserRole.AMBULANCE_STAFF and actor.linked_ambulance_id==sos.assigned_ambulance_id))
                amb=fresh.get(Ambulance,key)
                if not amb:
                    return False
                if actor.role==UserRole.PATIENT:
                    return fresh.query(EmergencyRequest.id).filter(
                        EmergencyRequest.patient_id==actor.linked_patient_id,
                        EmergencyRequest.assigned_ambulance_id==key,
                        EmergencyRequest.status.notin_(["PATIENT_ARRIVED","CANCELLED"])).first() is not None
                return ((actor.role==UserRole.HOSPITAL_ADMIN and actor.linked_hospital_id==amb.hospital_id)
                        or (actor.role==UserRole.AMBULANCE_STAFF and actor.linked_ambulance_id==key))
        except (PermissionError,HTTPException):
            return False
    ws.state.authorized=allowed_now


@router.websocket("/ws/emergency/{emergency_id}")
async def ws_emergency_tracking(
    websocket: WebSocket,
    emergency_id: str,
    db: Session = Depends(get_db),
):
    try:
        user = authenticate_websocket(websocket, db=db)
    except PermissionError:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    sos = db.get(EmergencyRequest, emergency_id)
    if not sos:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    patient_id = user.linked_patient_id or user.sub
    allowed = (
        (user.role == UserRole.PATIENT and sos.patient_id == patient_id)
        or (user.role == UserRole.HOSPITAL_ADMIN and (not user.linked_hospital_id or user.linked_hospital_id == sos.assigned_hospital_id))
        or (user.role == UserRole.AMBULANCE_STAFF and (not user.linked_ambulance_id or user.linked_ambulance_id == sos.assigned_ambulance_id))
    )
    if not allowed:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    room = f"emergency:{emergency_id}"
    guard(websocket,db,"emergency",emergency_id)
    await ws_manager.connect(room, websocket)
    try:
        # Connection recovery: push initial snapshot immediately on subscribe
        await websocket.send_json(
            {
                "event": "snapshot",
                "data": build_tracking_snapshot(db, sos, user),
            }
        )
        while True:
            msg = await receive_authorized(websocket)
            if msg == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        await ws_manager.disconnect(room, websocket)
    except Exception:
        await ws_manager.disconnect(room, websocket)


@router.websocket("/ws/ambulances/{ambulance_id}")
async def ws_ambulance_telemetry(
    websocket: WebSocket,
    ambulance_id: str,
    db: Session = Depends(get_db),
):
    try:
        user = authenticate_websocket(websocket, db=db)
    except PermissionError:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    amb = db.get(Ambulance, ambulance_id)
    if not amb:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    patient_id = user.linked_patient_id or user.sub
    patient_has_active_sos = (
        user.role == UserRole.PATIENT
        and db.query(EmergencyRequest)
        .filter(
            EmergencyRequest.patient_id == patient_id,
            EmergencyRequest.assigned_ambulance_id == ambulance_id,
            EmergencyRequest.status.notin_(["PATIENT_ARRIVED","CANCELLED"]),
        )
        .first()
        is not None
    )
    allowed = (
        patient_has_active_sos
        or (user.role == UserRole.HOSPITAL_ADMIN and (not user.linked_hospital_id or user.linked_hospital_id == amb.hospital_id))
        or (user.role == UserRole.AMBULANCE_STAFF and (not user.linked_ambulance_id or user.linked_ambulance_id == ambulance_id))
    )
    if not allowed:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    room = f"ambulance:{ambulance_id}"
    guard(websocket,db,"ambulance",ambulance_id)
    await ws_manager.connect(room, websocket)
    try:
        await websocket.send_json({"event": "snapshot", "data": hydrate_ambulance(amb)})
        while True:
            msg = await receive_authorized(websocket)
            if msg == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        await ws_manager.disconnect(room, websocket)
    except Exception:
        await ws_manager.disconnect(room, websocket)


@router.websocket("/ws/hospitals/{hospital_id}")
async def ws_hospital_dispatch(
    websocket: WebSocket,
    hospital_id: str,
    db: Session = Depends(get_db),
):
    try:
        user = authenticate_websocket(websocket, allowed_roles=[UserRole.HOSPITAL_ADMIN], db=db)
    except PermissionError:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    if user.linked_hospital_id and user.linked_hospital_id != hospital_id:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    room = f"hospital:{hospital_id}"
    guard(websocket,db,"hospital",hospital_id)
    await ws_manager.connect(room, websocket)
    try:
        await websocket.send_json({"event": "connected", "data": {"hospitalId": hospital_id}})
        while True:
            msg = await receive_authorized(websocket)
            if msg == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        await ws_manager.disconnect(room, websocket)
    except Exception:
        await ws_manager.disconnect(room, websocket)


@router.websocket("/ws/consultations/{appointment_id}")
async def ws_consultation_room(
    websocket: WebSocket,
    appointment_id: str,
    db: Session = Depends(get_db),
):
    try:
        user = authenticate_websocket(
            websocket,
            allowed_roles=[UserRole.PATIENT, UserRole.DOCTOR],
            db=db,
        )
    except PermissionError:
        await websocket.close(code=4403)
        return

    try:
        appt, participant_role, actor_name, peer_name = resolve_appointment_participant(
            db, appointment_id, user
        )
    except HTTPException:
        await websocket.close(code=4403)
        return

    if appt.status!="Upcoming":
        await websocket.close(code=4403)
        return
    guard(websocket,db,"consultation",appointment_id)
    initial_state = await consultation_manager.connect(
        appointment_id,
        websocket,
        user_id=user.sub,
        role=participant_role,
        name=actor_name,
    )
    try:
        await websocket.send_json(
            {
                "event": "room.state",
                "data": {
                    **initial_state,
                    "selfRole": participant_role,
                    "selfName": actor_name,
                    "peerName": peer_name,
                },
            }
        )
        await consultation_manager.broadcast_room(
            appointment_id,
            "presence.update",
            {
                "appointmentId": appointment_id,
                "userId": user.sub,
                "role": participant_role,
                "name": actor_name,
                "peerOnline": True,
                "peerInCall": False,
            },
            exclude_ws=websocket,
        )

        frame_times: deque[float] = deque()
        while True:
            raw = await receive_authorized(websocket)
            if len(raw.encode("utf-8")) > MAX_WS_FRAME_BYTES:
                await websocket.close(code=status.WS_1009_MESSAGE_TOO_BIG)
                break
            now_mono = time.monotonic()
            cutoff = now_mono - WS_RATE_WINDOW_SECONDS
            while frame_times and frame_times[0] < cutoff:
                frame_times.popleft()
            if len(frame_times) >= WS_RATE_MAX_FRAMES:
                await websocket.send_json({"event": "chat.error", "data": {"detail": "Rate limit exceeded."}})
                continue
            frame_times.append(now_mono)
            if raw == "ping":
                await websocket.send_json({"event": "pong"})
                continue
            try:
                frame = json.loads(raw)
            except Exception:
                continue
            event = str(frame.get("event") or frame.get("type") or "")
            data = frame.get("data") if isinstance(frame.get("data"), dict) else {}

            if event == "rtc.join":
                _entry, peer_state = await consultation_manager.update_participant(
                    appointment_id,
                    websocket,
                    inCall=True,
                    audioEnabled=bool(data.get("audioEnabled", True)),
                    videoEnabled=bool(data.get("videoEnabled", True)),
                )
                # Deterministic offerer rule: doctor initiates SDP offer to avoid WebRTC glare.
                both_in_call = bool(peer_state.get("peerInCall"))
                await consultation_manager.broadcast_room(
                    appointment_id,
                    "rtc.peer_joined",
                    {
                        "appointmentId": appointment_id,
                        "role": participant_role,
                        "name": actor_name,
                        "audioEnabled": bool(data.get("audioEnabled", True)),
                        "videoEnabled": bool(data.get("videoEnabled", True)),
                        "shouldCreateOffer": both_in_call and participant_role == "patient",
                    },
                    exclude_ws=websocket,
                )
                if both_in_call and participant_role == "doctor":
                    await websocket.send_json(
                        {
                            "event": "rtc.peer_joined",
                            "data": {
                                "appointmentId": appointment_id,
                                "role": "patient",
                                "name": peer_name,
                                "shouldCreateOffer": True,
                            },
                        }
                    )
            elif event in {"rtc.offer", "rtc.answer", "rtc.ice_candidate"}:
                await consultation_manager.broadcast_room(
                    appointment_id,
                    event,
                    {
                        **data,
                        "fromRole": participant_role,
                        "fromName": actor_name,
                    },
                    exclude_ws=websocket,
                )
            elif event == "rtc.media_state":
                audio_on = bool(data.get("audioEnabled", True))
                video_on = bool(data.get("videoEnabled", True))
                await consultation_manager.update_participant(
                    appointment_id,
                    websocket,
                    audioEnabled=audio_on,
                    videoEnabled=video_on,
                )
                await consultation_manager.broadcast_room(
                    appointment_id,
                    "rtc.media_state",
                    {
                        "appointmentId": appointment_id,
                        "role": participant_role,
                        "name": actor_name,
                        "audioEnabled": audio_on,
                        "videoEnabled": video_on,
                    },
                    exclude_ws=websocket,
                )
            elif event == "rtc.leave":
                await consultation_manager.update_participant(
                    appointment_id, websocket, inCall=False
                )
                await consultation_manager.broadcast_room(
                    appointment_id,
                    "rtc.peer_left",
                    {
                        "appointmentId": appointment_id,
                        "role": participant_role,
                        "name": actor_name,
                    },
                    exclude_ws=websocket,
                )
            elif event == "chat.typing":
                await consultation_manager.broadcast_room(
                    appointment_id,
                    "chat.typing",
                    {
                        "appointmentId": appointment_id,
                        "role": participant_role,
                        "name": actor_name,
                        "isTyping": bool(data.get("isTyping", False)),
                    },
                    exclude_ws=websocket,
                )
            elif event == "chat.message":
                peer_online = await consultation_manager.is_peer_online(appointment_id, user.sub)
                try:
                    msg_row, _created = create_chat_message(
                        db,
                        appt=appt,
                        user=user,
                        sender_role=participant_role,
                        sender_name=actor_name,
                        message_type=str(data.get("messageType") or "text"),
                        body=data.get("body"),
                        payload=data.get("payload"),
                        reply_to_message_id=data.get("replyToMessageId"),
                        client_temp_id=data.get("clientTempId"),
                        session_id=data.get("sessionId"),
                        peer_online=peer_online,
                    )
                except HTTPException as exc:
                    await websocket.send_json({"event": "chat.error", "data": {"detail": exc.detail}})
                    continue
                msg_dict = message_to_dict(msg_row)
                await consultation_manager.broadcast_room(
                    appointment_id,
                    "chat.message",
                    msg_dict,
                )
            elif event == "chat.read":
                updated, read_at, ids = mark_messages_read(
                    db,
                    appointment_id=appointment_id,
                    reader_user_id=user.sub,
                    up_to_message_id=data.get("upToMessageId"),
                )
                if updated > 0:
                    await consultation_manager.broadcast_room(
                        appointment_id,
                        "chat.read",
                        {
                            "appointmentId": appointment_id,
                            "readerRole": participant_role,
                            "readAt": read_at,
                            "messageIds": ids,
                            "updatedCount": updated,
                        },
                    )
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        removed = await consultation_manager.disconnect(appointment_id, websocket)
        if removed:
            remaining = await consultation_manager.get_state(appointment_id, exclude_user_id=user.sub)
            await consultation_manager.broadcast_room(
                appointment_id,
                "presence.update",
                {
                    "appointmentId": appointment_id,
                    "userId": user.sub,
                    "role": participant_role,
                    "name": actor_name,
                    "peerOnline": bool(remaining.get("peerOnline")),
                    "peerInCall": bool(remaining.get("peerInCall")),
                },
            )
            if removed.get("inCall"):
                await consultation_manager.broadcast_room(
                    appointment_id,
                    "rtc.peer_left",
                    {
                        "appointmentId": appointment_id,
                        "role": participant_role,
                        "name": actor_name,
                    },
                )
