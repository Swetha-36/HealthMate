"""Ambulance management, dispatch assignments, and live GPS location telemetry."""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.db.session import get_db
from app.db.spatial import to_wkt_point
from app.models.domain import Ambulance, AmbulanceAssignment, AmbulanceLocation, EmergencyRequest
from app.schemas.emergency_ambulance import (
    AmbulanceCreate,
    AmbulanceLocationPush,
    AmbulanceUpdate,
    AssignmentRespondRequest,
    AssignmentTripStatusRequest,
)
from app.services.emergency_service import compute_live_eta_minutes
from app.services.serializers import (
    create_id,
    hydrate_ambulance,
    log_audit,
    sanitize_emergency_for_role,
)
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/ambulances", tags=["Ambulances & Live Tracking"])


@router.get("")
def list_ambulances(
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN, UserRole.AMBULANCE_STAFF)),
    db: Session = Depends(get_db),
):
    query = db.query(Ambulance)
    if user.role == UserRole.AMBULANCE_STAFF and user.linked_ambulance_id:
        query = query.filter(Ambulance.id == user.linked_ambulance_id)
    elif user.role == UserRole.HOSPITAL_ADMIN and user.linked_hospital_id:
        query = query.filter(
            (Ambulance.hospital_id == user.linked_hospital_id) | (Ambulance.hospital_id.is_(None))
        )
    rows = query.order_by(Ambulance.vehicle_number.asc()).all()
    return {"ambulances": [hydrate_ambulance(a) for a in rows]}


@router.post("", status_code=status.HTTP_201_CREATED)
def register_ambulance(
    payload: AmbulanceCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.AMBULANCE_STAFF, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    vehicle = payload.vehicleNumber.strip().upper()
    if db.query(Ambulance).filter(Ambulance.vehicle_number == vehicle).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Vehicle number already registered.")

    has_coords = payload.latitude is not None and payload.longitude is not None
    if payload.hospitalId and payload.hospitalId != user.linked_hospital_id:
        raise HTTPException(403, "Hospital assignment mismatch")
    amb = Ambulance(
        id=create_id("amb"),
        staff_user_id=user.sub if user.role == UserRole.AMBULANCE_STAFF else None,
        hospital_id=payload.hospitalId or user.linked_hospital_id,
        vehicle_number=vehicle,
        driver_name=payload.driverName.strip(),
        driver_phone=payload.driverPhone.strip(),
        category=payload.category,
        availability_status="Available",
        current_latitude=payload.latitude if has_coords else None,
        current_longitude=payload.longitude if has_coords else None,
        current_location=to_wkt_point(payload.latitude, payload.longitude) if payload.latitude is not None and payload.longitude is not None else None,
        last_location_at=datetime.now(timezone.utc) if has_coords else None,
    )
    db.add(amb)
    db.commit()
    db.refresh(amb)
    return {"ambulance": hydrate_ambulance(amb)}


@router.put("/{ambulance_id}")
def update_ambulance(
    ambulance_id: str,
    payload: AmbulanceUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.AMBULANCE_STAFF, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    amb = db.get(Ambulance, ambulance_id)
    if not amb:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ambulance not found.")
    if user.role == UserRole.HOSPITAL_ADMIN and user.linked_hospital_id != amb.hospital_id:
        raise HTTPException(403, "Hospital assignment mismatch")
    if user.role == UserRole.AMBULANCE_STAFF and user.linked_ambulance_id != ambulance_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden: Cannot edit another ambulance.")

    if payload.vehicleNumber is not None:
        amb.vehicle_number = payload.vehicleNumber.strip().upper()
    if payload.driverName is not None:
        amb.driver_name = payload.driverName.strip()
    if payload.driverPhone is not None:
        amb.driver_phone = payload.driverPhone.strip()
    if payload.category is not None:
        amb.category = payload.category
    if payload.availabilityStatus is not None:
        amb.availability_status = payload.availabilityStatus
    if payload.latitude is not None and payload.longitude is not None:
        amb.current_latitude = payload.latitude
        amb.current_longitude = payload.longitude
        amb.current_location = to_wkt_point(payload.latitude, payload.longitude)
        amb.last_location_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(amb)
    return {"ambulance": hydrate_ambulance(amb)}


@router.post("/{ambulance_id}/location")
async def push_ambulance_location(
    ambulance_id: str,
    payload: AmbulanceLocationPush,
    user: AuthPrincipal = Depends(require_roles(UserRole.AMBULANCE_STAFF, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    amb = db.get(Ambulance, ambulance_id)
    if not amb:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ambulance not found.")
    if user.role == UserRole.HOSPITAL_ADMIN and user.linked_hospital_id != amb.hospital_id:
        raise HTTPException(403, "Hospital assignment mismatch")
    if user.role == UserRole.AMBULANCE_STAFF and user.linked_ambulance_id != ambulance_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden: Cannot post location for another ambulance.")

    now = datetime.now(timezone.utc)
    amb.current_latitude = payload.latitude
    amb.current_longitude = payload.longitude
    amb.current_location = to_wkt_point(payload.latitude, payload.longitude)
    amb.last_location_at = now

    active_assign = (
        db.query(AmbulanceAssignment)
        .filter(
            AmbulanceAssignment.ambulance_id == ambulance_id,
            AmbulanceAssignment.status.in_(["Assigned", "Accepted", "En Route", "Picked Up"]),
        )
        .order_by(AmbulanceAssignment.created_at.desc())
        .first()
    )

    eta_minutes = None
    distance_km = None
    emergency_request_id = None
    sos_hosp_id = amb.hospital_id
    if active_assign:
        emergency_request_id = active_assign.emergency_request_id
        sos = db.get(EmergencyRequest, emergency_request_id)
        if sos:
            sos_hosp_id = sos.assigned_hospital_id or sos_hosp_id
            distance_km, eta_minutes = await compute_live_eta_minutes(
                payload.latitude, payload.longitude, sos.latitude, sos.longitude
            )
            active_assign.eta_minutes = eta_minutes

    db.add(
        AmbulanceLocation(
            id=create_id("loc"),
            assignment_id=active_assign.id if active_assign else None,
            ambulance_id=ambulance_id,
            latitude=payload.latitude,
            longitude=payload.longitude,
            location=to_wkt_point(payload.latitude, payload.longitude),
            speed_kmh=payload.speedKmh,
            heading=payload.heading,
            recorded_by_user_id=user.sub,
            recorded_at=now,
        )
    )
    db.commit()

    telemetry = {
        "ambulanceId": ambulance_id,
        "emergencyRequestId": emergency_request_id,
        "coordinates": {"latitude": payload.latitude, "longitude": payload.longitude},
        "distanceKm": distance_km,
        "etaMinutes": eta_minutes,
        "speedKmh": payload.speedKmh,
        "heading": payload.heading,
        "recordedAt": now.isoformat(),
    }
    await ws_manager.broadcast(f"ambulance:{ambulance_id}", "ambulance.location", telemetry)
    if emergency_request_id:
        await ws_manager.broadcast(f"emergency:{emergency_request_id}", "ambulance.location", telemetry)
    if sos_hosp_id:
        await ws_manager.broadcast(f"hospital:{sos_hosp_id}", "ambulance.location", telemetry)

    return {"ok": True, "etaMinutes": eta_minutes, "distanceKm": distance_km, "recordedAt": now.isoformat()}


@router.get("/assignments")
def list_assignments(
    user: AuthPrincipal = Depends(require_roles(UserRole.AMBULANCE_STAFF, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    query = db.query(AmbulanceAssignment)
    if user.role == UserRole.AMBULANCE_STAFF and user.linked_ambulance_id:
        query = query.filter(AmbulanceAssignment.ambulance_id == user.linked_ambulance_id)
    elif user.role == UserRole.HOSPITAL_ADMIN and user.linked_hospital_id:
        query = query.filter(AmbulanceAssignment.hospital_id == user.linked_hospital_id)
    rows = query.order_by(AmbulanceAssignment.created_at.desc()).all()
    out = []
    for asgn in rows:
        sos = db.get(EmergencyRequest, asgn.emergency_request_id)
        out.append(
            {
                "id": asgn.id,
                "emergencyRequestId": asgn.emergency_request_id,
                "ambulanceId": asgn.ambulance_id,
                "hospitalId": asgn.hospital_id,
                "status": asgn.status,
                "rejectionReason": asgn.rejection_reason,
                "etaMinutes": asgn.eta_minutes,
                "startedAt": asgn.started_at.isoformat() if asgn.started_at else None,
                "pickedUpAt": asgn.picked_up_at.isoformat() if asgn.picked_up_at else None,
                "arrivedAt": asgn.arrived_at.isoformat() if asgn.arrived_at else None,
                "emergencyRequest": sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=True),
            }
        )
    return {"assignments": out}


@router.post("/assignments/{assign_id}/accept")
async def accept_assignment(
    assign_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.AMBULANCE_STAFF)),
    db: Session = Depends(get_db),
):
    assign = db.get(AmbulanceAssignment, assign_id, with_for_update=True)
    if not assign:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")
    if user.linked_ambulance_id and user.linked_ambulance_id != assign.ambulance_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")
    if assign.status in ("Rejected", "Arrived"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Assignment is no longer active.")

    amb = db.get(Ambulance, assign.ambulance_id, with_for_update=True)
    sos = db.get(EmergencyRequest, assign.emergency_request_id, with_for_update=True)
    if sos and sos.status in ("CANCELLED", "PATIENT_ARRIVED"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Emergency incident is already closed.")

    other_active = (
        db.query(AmbulanceAssignment)
        .filter(
            AmbulanceAssignment.ambulance_id == assign.ambulance_id,
            AmbulanceAssignment.id != assign_id,
            AmbulanceAssignment.status.in_(["Assigned", "Accepted", "En Route", "Picked Up"]),
        )
        .first()
    )
    if other_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ambulance already holds another active assignment.",
        )

    assign.status = "Accepted"
    if amb:
        amb.availability_status = "Dispatched"
    if sos:
        sos.assigned_ambulance_id = assign.ambulance_id
        sos.status = "AMBULANCE_ASSIGNED"
    log_audit(db, "emergency_request", assign.emergency_request_id, user.sub, user.role.value, "AMBULANCE_ACCEPTED", {"assignmentId": assign_id})
    db.commit()
    if sos:
        db.refresh(sos)
        payload = sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=False)
        if payload is not None:
            await ws_manager.broadcast(f"emergency:{sos.id}", "emergency.updated", payload)
    return {"ok": True, "emergencyStatus": sos.status if sos else None}


@router.post("/assignments/{assign_id}/reject")
async def reject_assignment(
    assign_id: str,
    payload: AssignmentRespondRequest = AssignmentRespondRequest(),
    user: AuthPrincipal = Depends(require_roles(UserRole.AMBULANCE_STAFF)),
    db: Session = Depends(get_db),
):
    assign = db.get(AmbulanceAssignment, assign_id, with_for_update=True)
    if not assign:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")
    if user.linked_ambulance_id and user.linked_ambulance_id != assign.ambulance_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")
    if assign.status == "Arrived":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Completed assignment cannot be rejected.")

    amb = db.get(Ambulance, assign.ambulance_id, with_for_update=True)
    sos = db.get(EmergencyRequest, assign.emergency_request_id, with_for_update=True)
    if sos and sos.status in ("CANCELLED", "PATIENT_ARRIVED"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Emergency incident is already closed.")

    assign.status = "Rejected"
    assign.rejection_reason = payload.reason.strip()
    if amb:
        amb.availability_status = "Available"
    if sos:
        sos.assigned_ambulance_id = None
        sos.status = "HOSPITAL_ACCEPTED"
    log_audit(
        db,
        "emergency_request",
        assign.emergency_request_id,
        user.sub,
        user.role.value,
        "AMBULANCE_REJECTED",
        {"assignmentId": assign_id, "reason": assign.rejection_reason},
    )
    db.commit()
    if sos:
        db.refresh(sos)
        await ws_manager.broadcast(
            f"emergency:{sos.id}",
            "emergency.updated",
            sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=False) or {},
        )
    return {"ok": True, "emergencyStatus": sos.status if sos else None}


@router.post("/assignments/{assign_id}/status")
async def update_trip_status(
    assign_id: str,
    payload: AssignmentTripStatusRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.AMBULANCE_STAFF)),
    db: Session = Depends(get_db),
):
    assign = db.get(AmbulanceAssignment, assign_id, with_for_update=True)
    if not assign:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found.")
    if user.linked_ambulance_id and user.linked_ambulance_id != assign.ambulance_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")

    now = datetime.now(timezone.utc)
    amb = db.get(Ambulance, assign.ambulance_id, with_for_update=True)
    sos = db.get(EmergencyRequest, assign.emergency_request_id, with_for_update=True)

    if sos and sos.status in ("CANCELLED", "PATIENT_ARRIVED"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot update a closed or arrived incident.")
    if assign.status == "Rejected":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot update a rejected assignment.")

    allowed_from = {
        "En Route": {"Assigned", "Accepted", "En Route"},
        "Picked Up": {"Assigned", "Accepted", "En Route", "Picked Up"},
        "Arrived": {"Assigned", "Accepted", "En Route", "Picked Up", "Arrived"},
    }
    if assign.status not in allowed_from.get(payload.status, set()):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Invalid trip transition from {assign.status} to {payload.status}.",
        )

    if payload.status == "En Route":
        assign.status = "En Route"
        assign.started_at = assign.started_at or now
        if amb:
            amb.availability_status = "On Trip"
        if sos:
            sos.status = "AMBULANCE_EN_ROUTE"
        log_audit(db, "emergency_request", assign.emergency_request_id, user.sub, user.role.value, "AMBULANCE_EN_ROUTE", {"assignmentId": assign_id})
    elif payload.status == "Picked Up":
        assign.status = "Picked Up"
        assign.picked_up_at = assign.picked_up_at or now
        log_audit(db, "emergency_request", assign.emergency_request_id, user.sub, user.role.value, "PATIENT_PICKED_UP", {"assignmentId": assign_id})
    elif payload.status == "Arrived":
        assign.status = "Arrived"
        assign.arrived_at = assign.arrived_at or now
        if amb:
            amb.availability_status = "Available"
        if sos:
            sos.status = "PATIENT_ARRIVED"
        log_audit(db, "emergency_request", assign.emergency_request_id, user.sub, user.role.value, "PATIENT_ARRIVED", {"assignmentId": assign_id})

    db.commit()
    if sos:
        db.refresh(sos)
        data = sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=False) or {}
        await ws_manager.broadcast(f"emergency:{sos.id}", "emergency.updated", data)
        if sos.assigned_hospital_id:
            await ws_manager.broadcast(f"hospital:{sos.assigned_hospital_id}", "emergency.updated", data)
    return {"ok": True, "emergencyStatus": sos.status if sos else None}
