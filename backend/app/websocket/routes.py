"""FastAPI WebSocket channels for live emergency state & ambulance tracking."""
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session

from app.core.dependencies import UserRole, authenticate_websocket
from app.websocket.manager import ws_manager
from app.models.domain import Ambulance, EmergencyRequest
from app.db.session import get_db
from app.services.emergency_service import build_tracking_snapshot
from app.services.serializers import hydrate_ambulance

router = APIRouter(tags=["WebSockets Live Tracking"])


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
            msg = await websocket.receive_text()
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
    await ws_manager.connect(room, websocket)
    try:
        await websocket.send_json({"event": "snapshot", "data": hydrate_ambulance(amb)})
        while True:
            msg = await websocket.receive_text()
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
    await ws_manager.connect(room, websocket)
    try:
        await websocket.send_json({"event": "connected", "data": {"hospitalId": hospital_id}})
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        await ws_manager.disconnect(room, websocket)
    except Exception:
        await ws_manager.disconnect(room, websocket)
