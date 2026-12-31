"""Emergency SOS management, hospital dispatch, escalation, and scoped QR access."""
import hmac
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, UserRole, get_current_user, require_roles
from app.core.rate_limit import limiter
from app.core.security import decrypt_sensitive_json
from app.db.session import get_db
from app.models.domain import (
    Ambulance,
    AmbulanceAssignment,
    AuditLog,
    EmergencyNotification,
    EmergencyRequest,
)
from app.schemas.emergency_ambulance import (
    EmergencyAcceptRequest,
    EmergencyQrAccessRequest,
    EmergencyReadinessUpdate,
    EmergencyRejectRequest,
    EmergencyTriggerRequest,
)
from app.services.emergency_service import (
    build_tracking_snapshot,
    create_emergency_sos,
    escalate_emergency_request,
)
from app.services.serializers import (
    create_id,
    emergency_active,
    emergency_token,
    log_audit,
    sanitize_emergency_for_role,
)
from app.tasks.celery_app import schedule_sos_escalation_check
from app.websocket.manager import ws_manager

router = APIRouter(tags=["Emergency SOS"])
settings = get_settings()


def _authorize_sos_viewer(user: AuthPrincipal, sos: EmergencyRequest) -> tuple[bool, bool, bool]:
    patient_id = user.linked_patient_id or user.sub
    owns_patient = user.role == UserRole.PATIENT and sos.patient_id == patient_id
    owns_hosp = user.role == UserRole.HOSPITAL_ADMIN and (
        user.linked_hospital_id is not None and user.linked_hospital_id == sos.assigned_hospital_id
    )
    owns_amb = user.role == UserRole.AMBULANCE_STAFF and (
        user.linked_ambulance_id is not None and user.linked_ambulance_id == sos.assigned_ambulance_id
    )
    if not (owns_patient or owns_hosp or owns_amb):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden for this emergency request.")
    return owns_patient, owns_hosp, owns_amb


async def _broadcast_sos_update(db: Session, sos: EmergencyRequest, user: AuthPrincipal, event_name: str = "emergency.updated") -> None:
    payload = sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=False)
    if not payload:
        return
    await ws_manager.broadcast(f"emergency:{sos.id}", event_name, payload)
    if sos.assigned_hospital_id:
        await ws_manager.broadcast(f"hospital:{sos.assigned_hospital_id}", event_name, payload)
    if sos.assigned_ambulance_id:
        await ws_manager.broadcast(f"ambulance:{sos.assigned_ambulance_id}", event_name, payload)


async def _trigger_sos_impl(payload: EmergencyTriggerRequest, user: AuthPrincipal, db: Session) -> dict:
    sos = create_emergency_sos(db, user, payload)
    schedule_sos_escalation_check(sos.id)
    out = sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=True)
    await _broadcast_sos_update(db, sos, user, "emergency.created")
    return {"emergencyRequest": out}


@router.post("/emergency", status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.rate_limit_sos)
async def trigger_sos_v2(
    request: Request,
    payload: EmergencyTriggerRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return await _trigger_sos_impl(payload, user, db)


@router.post("/emergency-requests", status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.rate_limit_sos)
async def trigger_sos_compat(
    request: Request,
    payload: EmergencyTriggerRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    return await _trigger_sos_impl(payload, user, db)


@router.get("/emergency")
@router.get("/emergency-requests")
def list_emergency_requests(
    limit: int = Query(default=30, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(EmergencyRequest)
    if user.role == UserRole.PATIENT:
        query = query.filter(EmergencyRequest.patient_id == (user.linked_patient_id or user.sub))
    elif user.role == UserRole.HOSPITAL_ADMIN and user.linked_hospital_id:
        query = query.filter(EmergencyRequest.assigned_hospital_id == user.linked_hospital_id)
    elif user.role == UserRole.AMBULANCE_STAFF and user.linked_ambulance_id:
        query = query.filter(EmergencyRequest.assigned_ambulance_id == user.linked_ambulance_id)

    else:
        raise HTTPException(403, "No emergency listing permission")
    total = query.count()
    rows = query.order_by(EmergencyRequest.created_at.desc()).offset(offset).limit(limit).all()
    return {
        "emergencyRequests": [
            sanitize_emergency_for_role(db, r, user, include_decrypted_medical=False) for r in rows
        ],
        "pagination": {"limit": limit, "offset": offset, "total": total},
    }


@router.get("/emergency/{request_id}")
@router.get("/emergency-requests/{request_id}")
def get_emergency_request(
    request_id: str,
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sos = db.get(EmergencyRequest, request_id)
    if not sos:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency request not found.")
    _authorize_sos_viewer(user, sos)
    return {"emergencyRequest": sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=True)}


@router.get("/emergency/{request_id}/tracking")
@router.get("/emergency-requests/{request_id}/tracking")
def get_emergency_tracking(
    request_id: str,
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sos = db.get(EmergencyRequest, request_id)
    if not sos:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency request not found.")
    _authorize_sos_viewer(user, sos)
    return {"tracking": build_tracking_snapshot(db, sos, user)}


@router.post("/emergency/{request_id}/qr-access")
@router.post("/emergency-requests/{request_id}/qr-access")
def access_emergency_qr(
    request_id: str,
    payload: EmergencyQrAccessRequest = EmergencyQrAccessRequest(),
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN, UserRole.AMBULANCE_STAFF)),
    db: Session = Depends(get_db),
):
    sos = db.get(EmergencyRequest, request_id)
    if not sos:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency request not found.")
    _authorize_sos_viewer(user, sos)

    provided_token = (payload.token or "").strip()
    if not provided_token:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Valid emergency QR access token is required.",
        )
    if not hmac.compare_digest(provided_token.encode(), emergency_token(sos).encode()):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid emergency QR access token.",
        )

    exp = sos.emergency_qr_expires_at
    if exp and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if not exp or not emergency_active(sos):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Time-limited emergency QR token has expired.")

    log_audit(
        db,
        "emergency_request",
        sos.id,
        user.sub,
        user.role.value,
        "QR_EMERGENCY_ACCESSED",
        {"tokenVerified": True},
    )
    from app.models.domain import Patient
    from app.services.privacy import record
    patient=db.get(Patient,sos.patient_id) if sos.patient_id else None
    if patient and patient.user_id:
        record(db,patient.user_id,user.sub,"DISCLOSURE","emergency_summary",user.role.value,{"case":sos.id})
    db.commit()

    medical = decrypt_sensitive_json(sos.consent_authorized_medical_enc) or {}
    return {
        "emergencyQrSummary": {
            "emergencyRequestId": sos.id,
            "patientName": sos.patient_name,
            "expiresAt": exp.isoformat(),
            **medical,
        }
    }


@router.post("/emergency/{request_id}/accept")
@router.post("/emergency-requests/{request_id}/accept")
async def accept_emergency_request(
    request_id: str,
    payload: EmergencyAcceptRequest = EmergencyAcceptRequest(),
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    sos = db.get(EmergencyRequest, request_id)
    if not sos:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency request not found.")
    _authorize_sos_viewer(user, sos)

    sos=db.get(EmergencyRequest, request_id, with_for_update=True,populate_existing=True)
    if sos is None:
        raise HTTPException(404, "Emergency request not found.")
    _authorize_sos_viewer(user,sos)
    if sos.status not in ("HOSPITAL_NOTIFIED","HOSPITAL_ACCEPTED") or sos.assigned_ambulance_id:
        raise HTTPException(409,"Incident already assigned or no longer active.")
    next_status = "HOSPITAL_ACCEPTED"
    if payload.ambulanceId:
        amb = db.get(Ambulance, payload.ambulanceId,with_for_update=True)
        if not amb:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected ambulance not found.")
        if amb.hospital_id and sos.assigned_hospital_id and amb.hospital_id != sos.assigned_hospital_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: Ambulance belongs to a different hospital.",
            )
        if amb.availability_status != "Available":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Selected ambulance is already active on another dispatch.",
            )
        sos.assigned_ambulance_id = amb.id
        next_status = "AMBULANCE_ASSIGNED"
        amb.availability_status = "Dispatched"
        db.add(
            AmbulanceAssignment(
                id=create_id("ambas"),
                emergency_request_id=sos.id,
                ambulance_id=amb.id,
                hospital_id=sos.assigned_hospital_id,
                staff_user_id=amb.staff_user_id,
                status="Assigned",
            )
        )
        db.add(
            EmergencyNotification(
                id=create_id("enotif"),
                emergency_request_id=sos.id,
                target_role="AMBULANCE_STAFF",
                target_entity_id=amb.id,
                recipient_user_id=amb.staff_user_id,
                title=f"New Dispatch Assignment ({amb.vehicle_number})",
                body=f"Pickup {sos.patient_name} ({sos.emergency_type or 'Emergency'}).",
                delivery_status="DELIVERED",
            )
        )
        log_audit(db, "emergency_request", sos.id, user.sub, user.role.value, "AMBULANCE_ASSIGNED", {"ambulanceId": amb.id})

    sos.status = next_status
    sos.hospital_readiness_notes = payload.readinessNotes.strip()
    log_audit(
        db,
        "emergency_request",
        sos.id,
        user.sub,
        user.role.value,
        "HOSPITAL_ACCEPTED",
        {"hospitalId": sos.assigned_hospital_id},
    )
    db.commit()
    db.refresh(sos)
    await _broadcast_sos_update(db, sos, user, "emergency.updated")
    return {"emergencyRequest": sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=True)}


@router.post("/emergency/{request_id}/reject")
@router.post("/emergency-requests/{request_id}/reject")
async def reject_emergency_request(
    request_id: str,
    payload: EmergencyRejectRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    sos = db.get(EmergencyRequest, request_id)
    if not sos:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency request not found.")
    _authorize_sos_viewer(user, sos)

    sos.status = "HOSPITAL_REJECTED"
    sos.rejection_reason = payload.reason.strip()
    log_audit(
        db,
        "emergency_request",
        sos.id,
        user.sub,
        user.role.value,
        "HOSPITAL_REJECTED",
        {"reason": sos.rejection_reason},
    )
    db.commit()
    db.refresh(sos)
    await _broadcast_sos_update(db, sos, user, "emergency.updated")
    return {"emergencyRequest": sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=True)}


@router.post("/emergency/{request_id}/escalate")
@router.post("/emergency-requests/{request_id}/escalate")
async def escalate_sos_endpoint(
    request_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    sos = db.get(EmergencyRequest, request_id)
    if not sos:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency request not found.")
    _authorize_sos_viewer(user, sos)
    updated = escalate_emergency_request(
        db,
        sos,
        actor_user_id=user.sub,
        actor_role=user.role.value,
        reason="Manual/automated escalation requested",
    )
    await _broadcast_sos_update(db, updated, user, "emergency.escalated")
    return {"emergencyRequest": sanitize_emergency_for_role(db, updated, user, include_decrypted_medical=True)}


@router.put("/emergency/{request_id}/readiness")
@router.put("/emergency-requests/{request_id}/readiness")
async def update_readiness(
    request_id: str,
    payload: EmergencyReadinessUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    sos = db.get(EmergencyRequest, request_id)
    if not sos:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency request not found.")
    _authorize_sos_viewer(user, sos)

    sos.hospital_readiness_notes = payload.readinessNotes.strip()
    if payload.confirmArrival:
        sos.status = "PATIENT_ARRIVED"
        if sos.assigned_ambulance_id:
            amb = db.get(Ambulance, sos.assigned_ambulance_id)
            if amb:
                amb.availability_status = "Available"
        assign = (
            db.query(AmbulanceAssignment)
            .filter(AmbulanceAssignment.emergency_request_id == sos.id)
            .order_by(AmbulanceAssignment.created_at.desc())
            .first()
        )
        if assign:
            assign.status = "Arrived"
            assign.arrived_at = datetime.now(timezone.utc)
    log_audit(
        db,
        "emergency_request",
        sos.id,
        user.sub,
        user.role.value,
        "PATIENT_ARRIVED" if payload.confirmArrival else "READINESS_UPDATED",
        {"readinessNotes": sos.hospital_readiness_notes},
    )
    db.commit()
    db.refresh(sos)
    await _broadcast_sos_update(db, sos, user, "emergency.updated")
    return {"emergencyRequest": sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=True)}


@router.post("/emergency/{request_id}/cancel")
@router.post("/emergency-requests/{request_id}/cancel")
async def cancel_emergency_request(
    request_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    sos = db.get(EmergencyRequest, request_id)
    if not sos:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency request not found.")
    _authorize_sos_viewer(user, sos)
    sos.status = "CANCELLED"
    if sos.assigned_ambulance_id:
        amb = db.get(Ambulance, sos.assigned_ambulance_id)
        if amb:
            amb.availability_status = "Available"
    log_audit(db, "emergency_request", sos.id, user.sub, user.role.value, "SOS_CANCELLED", {})
    db.commit()
    db.refresh(sos)
    await _broadcast_sos_update(db, sos, user, "emergency.updated")
    return {"emergencyRequest": sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=True)}


@router.get("/emergency/{request_id}/audit")
@router.get("/emergency-requests/{request_id}/audit")
def get_emergency_audit_logs(
    request_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    sos = db.get(EmergencyRequest, request_id)
    if not sos:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency request not found.")
    _authorize_sos_viewer(user, sos)
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.entity_type == "emergency_request", AuditLog.entity_id == request_id)
        .order_by(AuditLog.created_at.asc())
        .all()
    )
    return {
        "auditLogs": [
            {
                "id": entry.id,
                "actorRole": entry.actor_role,
                "action": entry.action,
                "details": entry.details,
                "createdAt": entry.created_at.isoformat(),
            }
            for entry in logs
        ]
    }
