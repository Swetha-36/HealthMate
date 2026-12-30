"""Emergency SOS selection, notification, escalation, and ambulance tracking services."""
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal
from app.core.security import encrypt_sensitive_json
from app.db.spatial import haversine_km, is_postgres, st_distance_km_expr, to_wkt_point
from app.models.domain import (
    Ambulance,
    AmbulanceAssignment,
    AmbulanceLocation,
    Doctor,
    DoctorHospitalAssignment,
    EmergencyNotification,
    EmergencyRequest,
    Hospital,
)
from app.schemas.emergency_ambulance import EmergencyTriggerRequest
from app.services.google_maps_service import google_maps_service
from app.services.serializers import create_id, log_audit, sanitize_emergency_for_role


def find_candidate_emergency_hospitals(
    db: Session,
    latitude: float,
    longitude: float,
    exclude_hospital_ids: Optional[set[str]] = None,
    require_bed: bool = True,
) -> List[tuple[Hospital, float]]:
    excluded = exclude_hospital_ids or set()
    query = db.query(Hospital).options(selectinload(Hospital.beds)).filter(
        Hospital.deleted_at.is_(None),
        Hospital.is_open.is_(True),
        Hospital.emergency_available.is_(True),
    )
    if is_postgres(db):
        query = query.order_by(st_distance_km_expr(Hospital.location, latitude, longitude))

    candidates: List[tuple[Hospital, float]] = []
    for hosp in query.all():
        if hosp.id in excluded:
            continue
        # Emergency SOS routes exclusively to 24/7 Allopathy ER facilities.
        if hosp.supported_systems_json:
            try:
                systems = json.loads(hosp.supported_systems_json)
                if isinstance(systems, list) and "allopathy" not in systems:
                    continue
            except Exception:
                pass
        avail_beds = sum(b.available_beds for b in (hosp.beds or []))
        if require_bed and avail_beds <= 0:
            continue
        dist = haversine_km(latitude, longitude, hosp.latitude, hosp.longitude) or 0.0
        candidates.append((hosp, dist))

    candidates.sort(key=lambda item: item[1])
    return candidates


def create_emergency_sos(
    db: Session,
    user: AuthPrincipal,
    payload: EmergencyTriggerRequest,
    commit: bool = True,
    transport_only: bool = False,
) -> EmergencyRequest:
    patient_id = user.linked_patient_id or user.sub
    patient_name = (payload.patientName or user.full_name or "Patient").strip()

    candidates = find_candidate_emergency_hospitals(db, payload.latitude, payload.longitude, require_bed=not transport_only)
    chosen_hosp: Optional[Hospital] = None
    chosen_dist: Optional[float] = None

    if payload.preferredHospitalId:
        for h, dist in candidates:
            if h.id == payload.preferredHospitalId:
                chosen_hosp, chosen_dist = h, dist
                break
    if not chosen_hosp and candidates:
        chosen_hosp, chosen_dist = candidates[0]

    expires_at = datetime.now(timezone.utc) + timedelta(hours=2)
    qr_token = payload.emergencyQrToken or f"MC-SOS-{secrets.token_hex(4).upper()}"
    medical_src = payload.consentMedical or payload.emergencyQrPayload
    emergency_contact = (
        (medical_src.emergencyContact if medical_src and medical_src.emergencyContact else None)
        or " ".join(filter(None, [payload.emergencyContactName, payload.emergencyContactPhone])).strip()
    )

    encrypted_medical = encrypt_sensitive_json(
        {
            "patientFirstName": patient_name.split(" ")[0],
            "bloodGroup": medical_src.bloodGroup if medical_src and medical_src.bloodGroup else "Unknown",
            "allergies": medical_src.allergies if medical_src and medical_src.allergies else "Not disclosed",
            "conditions": medical_src.conditions if medical_src and medical_src.conditions else "Not disclosed",
            "emergencyInstructions": medical_src.emergencyInstructions if medical_src and medical_src.emergencyInstructions else "",
            "emergencyContact": emergency_contact,
            "consentScope": "TIME_LIMITED_EMERGENCY_SOS",
            "expiresAt": expires_at.isoformat(),
        }
    )

    initial_status = "HOSPITAL_NOTIFIED" if chosen_hosp else "SOS_TRIGGERED"
    sos = EmergencyRequest(
        id=create_id("sos"),
        patient_id=patient_id,
        patient_name=patient_name,
        patient_location_text=payload.patientLocationText.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        location=to_wkt_point(payload.latitude, payload.longitude),
        emergency_type=payload.emergencyType.strip(),
        consent_authorized_medical_enc=encrypted_medical,
        emergency_qr_token=qr_token,
        emergency_qr_expires_at=expires_at,
        assigned_hospital_id=chosen_hosp.id if chosen_hosp else None,
        status=initial_status,
    )
    db.add(sos)
    db.flush()

    log_audit(
        db,
        "emergency_request",
        sos.id,
        user.sub,
        user.role.value,
        "SOS_TRIGGERED",
        {"latitude": payload.latitude, "longitude": payload.longitude, "emergencyType": sos.emergency_type},
    )

    if chosen_hosp:
        log_audit(
            db,
            "emergency_request",
            sos.id,
            user.sub,
            user.role.value,
            "HOSPITAL_NOTIFIED",
            {"hospitalId": chosen_hosp.id, "distanceKm": chosen_dist},
        )
        db.add(
            EmergencyNotification(
                id=create_id("enotif"),
                emergency_request_id=sos.id,
                target_role="HOSPITAL_ADMIN",
                target_entity_id=chosen_hosp.id,
                recipient_user_id=chosen_hosp.admin_user_id,
                title=f"Incoming Emergency SOS: {sos.emergency_type}",
                body=f"{patient_name} • {chosen_dist} km away. Scoped QR valid until {expires_at.isoformat()}.",
                delivery_status="DELIVERED",
            )
        )
        er_docs = (
            db.query(Doctor)
            .join(DoctorHospitalAssignment, DoctorHospitalAssignment.doctor_id == Doctor.id)
            .filter(
                DoctorHospitalAssignment.hospital_id == chosen_hosp.id,
                Doctor.emergency_available.is_(True),
            )
            .all()
        )
        for doc in er_docs:
            db.add(
                EmergencyNotification(
                    id=create_id("enotif"),
                    emergency_request_id=sos.id,
                    target_role="DOCTOR",
                    target_entity_id=doc.id,
                    recipient_user_id=doc.user_id,
                    title=f"Emergency Standby Alert ({chosen_hosp.name})",
                    body=f"{sos.emergency_type} incoming ({chosen_dist} km).",
                    delivery_status="DELIVERED",
                )
            )
    else:
        log_audit(
            db,
            "emergency_request",
            sos.id,
            user.sub,
            user.role.value,
            "NO_ELIGIBLE_HOSPITAL_FOUND",
            {"latitude": payload.latitude, "longitude": payload.longitude},
        )

    if commit:
        db.commit()
        db.refresh(sos)
    return sos


def escalate_emergency_request(
    db: Session,
    sos: EmergencyRequest,
    actor_user_id: Optional[str],
    actor_role: str,
    reason: str = "Escalating to next nearest emergency hospital",
) -> EmergencyRequest:
    excluded = {sos.assigned_hospital_id} if sos.assigned_hospital_id else set()
    next_candidates = find_candidate_emergency_hospitals(
        db, sos.latitude, sos.longitude, exclude_hospital_ids=excluded
    )
    if next_candidates:
        next_hosp, dist = next_candidates[0]
        sos.assigned_hospital_id = next_hosp.id
        sos.status = "HOSPITAL_NOTIFIED"
        sos.escalation_count += 1
        db.add(
            EmergencyNotification(
                id=create_id("enotif"),
                emergency_request_id=sos.id,
                target_role="HOSPITAL_ADMIN",
                target_entity_id=next_hosp.id,
                recipient_user_id=next_hosp.admin_user_id,
                title=f"Escalated Emergency SOS: {sos.emergency_type}",
                body=f"{sos.patient_name} ({dist} km away). Re-routed after: {reason}",
                delivery_status="DELIVERED",
            )
        )
        log_audit(
            db,
            "emergency_request",
            sos.id,
            actor_user_id,
            actor_role,
            "SOS_ESCALATED_REASSIGNED",
            {"nextHospitalId": next_hosp.id, "distanceKm": dist, "reason": reason},
        )
    else:
        sos.status = "ESCALATED"
        sos.escalation_count += 1
        log_audit(
            db,
            "emergency_request",
            sos.id,
            actor_user_id,
            actor_role,
            "SOS_ESCALATED_NO_ALTERNATIVE",
            {"reason": reason},
        )
    db.commit()
    db.refresh(sos)
    return sos


async def compute_live_eta_minutes(
    amb_lat: Optional[float],
    amb_lng: Optional[float],
    dest_lat: float,
    dest_lng: float,
) -> tuple[Optional[float], Optional[int]]:
    if amb_lat is None or amb_lng is None:
        return None, None
    settings = get_settings()
    if settings.google_maps_api_key.strip():
        try:
            route = await google_maps_service.compute_route(amb_lat, amb_lng, dest_lat, dest_lng)
            return route["distanceKm"], route["etaMinutes"]
        except Exception:
            pass
    dist_km = haversine_km(amb_lat, amb_lng, dest_lat, dest_lng)
    if dist_km is None:
        return None, None
    return dist_km, max(1, round((dist_km / 40.0) * 60))


def build_tracking_snapshot(
    db: Session,
    sos: EmergencyRequest,
    user: AuthPrincipal,
) -> Dict[str, Any]:
    amb = db.get(Ambulance, sos.assigned_ambulance_id) if sos.assigned_ambulance_id else None
    assignment = (
        db.query(AmbulanceAssignment)
        .filter(AmbulanceAssignment.emergency_request_id == sos.id)
        .order_by(AmbulanceAssignment.created_at.desc())
        .first()
    )
    history = (
        db.query(AmbulanceLocation)
        .filter(AmbulanceLocation.assignment_id == assignment.id)
        .order_by(AmbulanceLocation.recorded_at.asc())
        .all()
        if assignment
        else []
    )
    dist_km = (
        haversine_km(amb.current_latitude, amb.current_longitude, sos.latitude, sos.longitude)
        if amb and amb.current_latitude is not None and amb.current_longitude is not None
        else None
    )
    eta_minutes = (
        max(1, round((dist_km / 40.0) * 60))
        if dist_km is not None
        else (assignment.eta_minutes if assignment else None)
    )
    return {
        "emergencyRequestId": sos.id,
        "status": sos.status,
        "patientCoordinates": {"latitude": sos.latitude, "longitude": sos.longitude},
        "ambulance": (
            {
                "id": amb.id,
                "vehicleNumber": amb.vehicle_number,
                "driverName": amb.driver_name,
                "driverPhone": amb.driver_phone,
                "category": amb.category,
                "availabilityStatus": amb.availability_status,
                "coordinates": (
                    {"latitude": amb.current_latitude, "longitude": amb.current_longitude}
                    if amb.current_latitude is not None and amb.current_longitude is not None
                    else None
                ),
                "lastLocationAt": amb.last_location_at.isoformat() if amb.last_location_at else None,
            }
            if amb
            else None
        ),
        "distanceKm": dist_km,
        "etaMinutes": eta_minutes,
        "history": [
            {
                "latitude": pt.latitude,
                "longitude": pt.longitude,
                "speedKmh": pt.speed_kmh,
                "heading": pt.heading,
                "recordedAt": pt.recorded_at.isoformat(),
            }
            for pt in history
        ],
        "emergency": sanitize_emergency_for_role(db, sos, user, include_decrypted_medical=False),
    }
