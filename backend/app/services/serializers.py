"""DTO serializers and audit-log helpers aligned with HealthMate React Native contracts."""
import json
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import AuthPrincipal, UserRole
from app.core.security import decrypt_sensitive_json
from app.db.spatial import haversine_km
from app.models.domain import (
    Ambulance,
    AmbulanceAssignment,
    Appointment,
    AuditLog,
    Doctor,
    DoctorAvailability,
    DoctorHospitalAssignment,
    EmergencyRequest,
    Hospital,
)


def create_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(6)}"


def log_audit(
    db: Session,
    entity_type: str,
    entity_id: str,
    actor_user_id: Optional[str],
    actor_role: str,
    action: str,
    details: Optional[Dict[str, Any]] = None,
) -> AuditLog:
    row = AuditLog(
        id=create_id("aud"),
        entity_type=entity_type,
        entity_id=entity_id,
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        action=action,
        details={k:v for k,v in (details or {}).items() if k in {"tokenVerified","active","count","success","revoked","enabled"} and isinstance(v,(int,bool))},
    )
    db.add(row)
    return row


def availability_by_doctor(db, ids):
    result = {}
    if ids:
        for row in db.query(DoctorAvailability).filter(DoctorAvailability.doctor_id.in_(ids)):
            result.setdefault(row.doctor_id, row)
    return result


def hydrate_doctors(db, doctors, user_lat=None, user_lng=None):
    if not doctors:
        return []
    ids = [doc.id for doc in doctors]
    assignments = {}
    links = db.query(DoctorHospitalAssignment).options(
        joinedload(DoctorHospitalAssignment.hospital)
    ).filter(DoctorHospitalAssignment.doctor_id.in_(ids))
    for link in links:
        current = assignments.get(link.doctor_id)
        if current is None or (link.is_primary and not current.is_primary):
            assignments[link.doctor_id] = link
    hours = availability_by_doctor(db, ids)
    return [_doctor_out(doc, assignments.get(doc.id), hours.get(doc.id), user_lat, user_lng)
            for doc in doctors]


def hydrate_doctor(db: Session, doc: Doctor, user_lat=None, user_lng=None) -> Dict[str, Any]:
    return hydrate_doctors(db, [doc], user_lat, user_lng)[0]


def _safe_json_list(raw: Optional[str], fallback: List[str]) -> List[str]:
    if not raw:
        return list(fallback)
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x) for x in parsed if x is not None]
    except Exception:
        pass
    return list(fallback)


def _doctor_out(doc, primary_assign, avail, user_lat, user_lng):
    hosp = primary_assign.hospital if primary_assign else None
    dist_km = (
        haversine_km(user_lat, user_lng, hosp.latitude, hosp.longitude)
        if hosp and user_lat is not None and user_lng is not None
        else None
    )
    langs = _safe_json_list(getattr(doc, "languages_json", None), doc.languages or ["English"])
    treats_kw = _safe_json_list(getattr(doc, "treats_keywords_json", None), [])
    system_key = getattr(doc, "medical_system_key", None) or "allopathy"
    deg = getattr(doc, "degree_qualification", None) or doc.qualifications
    council = getattr(doc, "registration_council", None) or (
        "NMC — National Medical Commission" if system_key == "allopathy" else ""
    )
    return {
        "id": doc.id,
        "fullName": doc.full_name,
        "specialization": doc.specialization,
        "qualifications": doc.qualifications,
        "medicalSystemKey": system_key,
        "roleKey": getattr(doc, "role_key", None),
        "degreeQualification": deg,
        "registrationCouncil": council,
        "registrationNumber": getattr(doc, "registration_number", None) or "",
        "roleSummary": getattr(doc, "role_summary", None) or doc.about or "",
        "treatsKeywords": treats_kw,
        "experienceYears": doc.experience_years,
        "rating": doc.rating,
        "reviewCount": doc.review_count,
        "inPersonFee": doc.in_person_fee,
        "videoFee": doc.video_fee,
        "currency": doc.currency,
        "phone": doc.phone,
        "photoUrl": doc.photo_url,
        "about": doc.about,
        "languages": langs,
        "emergencyAvailable": bool(doc.emergency_available),
        "hospitalId": hosp.id if hosp else None,
        "hospitalName": hosp.name if hosp else None,
        "hospitalAddress": f"{hosp.address}, {hosp.city}" if hosp else None,
        "hospitalPhone": hosp.phone if hosp else None,
        "city": hosp.city if hosp else None,
        "area": hosp.area if hosp else None,
        "coordinates": {"latitude": hosp.latitude, "longitude": hosp.longitude} if hosp else None,
        "distanceKm": dist_km,
        "consultationTimings": primary_assign.consultation_timings if primary_assign else "09:00 AM - 05:00 PM",
        "workingDays": primary_assign.working_days if primary_assign else [1, 2, 3, 4, 5],
        "consultationTypes": avail.consultation_types if avail else ["In-Person", "Video"],
        "slotTemplate": avail.slot_template if avail else ["09:00", "10:30", "14:00", "16:00"],
        "videoSlotTemplate": avail.video_slot_template if avail else ["09:30", "13:00", "17:00"],
        "unavailableDates": avail.unavailable_dates if avail else [],
        "currentStatus": avail.current_status if avail else "Available",
    }


def hydrate_hospital(
    db: Session,
    hosp: Hospital,
    user_lat: Optional[float] = None,
    user_lng: Optional[float] = None,
    *, availability=None,
) -> Dict[str, Any]:
    if availability is None:
        availability = availability_by_doctor(db, [a.doctor_id for a in hosp.doctor_assignments])
    beds = hosp.beds or []
    bed_summary = {
        "totalBeds": sum(b.total_beds for b in beds),
        "occupiedBeds": sum(b.occupied_beds for b in beds),
        "availableBeds": sum(b.available_beds for b in beds),
        "icuAvailable": next((b.available_beds for b in beds if b.category == "ICU"), 0),
        "generalAvailable": next((b.available_beds for b in beds if b.category == "General"), 0),
        "emergencyAvailableBeds": next((b.available_beds for b in beds if b.category == "Emergency"), 0),
    }
    doctors_out: List[Dict[str, Any]] = []
    for assign in hosp.doctor_assignments or []:
        doc = assign.doctor
        if not doc:
            continue
        avail = availability.get(doc.id)
        doc_sys = getattr(doc, "medical_system_key", None) or "allopathy"
        doctors_out.append(
            {
                "id": doc.id,
                "fullName": doc.full_name,
                "specialization": doc.specialization,
                "qualifications": doc.qualifications,
                "medicalSystemKey": doc_sys,
                "roleKey": getattr(doc, "role_key", None),
                "degreeQualification": getattr(doc, "degree_qualification", None) or doc.qualifications,
                "registrationCouncil": getattr(doc, "registration_council", None) or "",
                "experienceYears": doc.experience_years,
                "rating": doc.rating,
                "reviewCount": doc.review_count,
                "inPersonFee": doc.in_person_fee,
                "videoFee": doc.video_fee,
                "currency": doc.currency,
                "phone": doc.phone,
                "photoUrl": doc.photo_url,
                "emergencyAvailable": bool(doc.emergency_available or assign.emergency_on_call),
                "isPrimary": bool(assign.is_primary),
                "consultationTimings": assign.consultation_timings or "09:00 AM - 05:00 PM",
                "workingDays": assign.working_days or [1, 2, 3, 4, 5],
                "assignmentStatus": assign.status,
                "consultationTypes": avail.consultation_types if avail else ["In-Person", "Video"],
                "slotTemplate": avail.slot_template if avail else ["09:00", "10:30", "14:00"],
                "currentStatus": avail.current_status if avail else "Available",
            }
        )

    dist = (
        haversine_km(user_lat, user_lng, hosp.latitude, hosp.longitude)
        if user_lat is not None and user_lng is not None
        else None
    )
    supported_systems = _safe_json_list(getattr(hosp, "supported_systems_json", None), ["allopathy"])
    return {
        "id": hosp.id,
        "source": "verified_healthmate",
        "verifiedBadge": bool(hosp.verified_badge),
        "googlePlaceId": hosp.google_place_id,
        "adminUserId": hosp.admin_user_id,
        "facilityType": getattr(hosp, "facility_type", None) or "Multi-Specialty Hospital",
        "supportedSystems": supported_systems,
        "name": hosp.name,
        "logoUri": hosp.logo_uri,
        "address": hosp.address,
        "city": hosp.city,
        "area": hosp.area or "",
        "pinCode": hosp.pin_code or "",
        "coordinates": {"latitude": hosp.latitude, "longitude": hosp.longitude},
        "distanceKm": dist,
        "phone": hosp.phone,
        "email": hosp.email or "",
        "description": hosp.description or "",
        "operatingHours": hosp.operating_hours,
        "isOpen": bool(hosp.is_open),
        "emergencyAvailable": bool(hosp.emergency_available),
        "photos": [
            {"id": p.id, "uri": p.photo_uri, "caption": p.caption or "", "sortOrder": p.sort_order}
            for p in sorted(hosp.photos or [], key=lambda x: (x.sort_order, x.created_at))
        ],
        "facilities": [
            {
                "id": f.id,
                "code": f.facility_code,
                "label": f.label,
                "available": bool(f.available),
                "details": f.details or "",
            }
            for f in sorted(hosp.facilities or [], key=lambda x: x.label)
        ],
        "equipment": [
            {
                "id": e.id,
                "name": e.name,
                "category": e.category,
                "totalQuantity": e.total_quantity,
                "availableQuantity": e.available_quantity,
                "status": e.status,
                "updatedAt": e.updated_at.isoformat(),
            }
            for e in sorted(hosp.equipment or [], key=lambda x: x.name)
        ],
        "beds": [
            {
                "id": b.id,
                "category": b.category,
                "totalBeds": b.total_beds,
                "occupiedBeds": b.occupied_beds,
                "availableBeds": b.available_beds,
                "updatedAt": b.updated_at.isoformat(),
            }
            for b in (hosp.beds or [])
        ],
        "bedSummary": bed_summary,
        "doctors": doctors_out,
        "totalDoctors": len(doctors_out),
        "availableDoctorsCount": sum(
            1 for d in doctors_out if d["assignmentStatus"] == "Active" and d["currentStatus"] != "Off Duty"
        ),
        "emergencyDoctorsCount": sum(
            1 for d in doctors_out if d["assignmentStatus"] == "Active" and d["emergencyAvailable"]
        ),
        "updatedAt": hosp.updated_at.isoformat(),
    }


def hydrate_appointments(db: Session, appts: List[Appointment]) -> List[Dict[str, Any]]:
    if not appts:
        return []
    doctor_ids = {a.doctor_id for a in appts if a.doctor_id}
    hospital_ids = {a.hospital_id for a in appts if a.hospital_id}
    doctors = (
        {d.id: d for d in db.query(Doctor).filter(Doctor.id.in_(doctor_ids)).all()}
        if doctor_ids
        else {}
    )
    hospitals = (
        {h.id: h for h in db.query(Hospital).filter(Hospital.id.in_(hospital_ids)).all()}
        if hospital_ids
        else {}
    )
    out: List[Dict[str, Any]] = []
    for appt in appts:
        doc = doctors.get(appt.doctor_id)
        hosp = hospitals.get(appt.hospital_id) if appt.hospital_id else None
        out.append(
            {
                "id": appt.id,
                "bookingCode": appt.booking_code,
                "patientId": appt.patient_id,
                "patientName": appt.patient_name,
                "doctorId": appt.doctor_id,
                "doctorName": doc.full_name if doc else "Doctor",
                "specialization": doc.specialization if doc else "",
                "hospitalId": appt.hospital_id,
                "hospitalName": hosp.name if hosp else "",
                "date": appt.appointment_date,
                "time": appt.appointment_time,
                "consultationType": appt.consultation_type,
                "reason": appt.reason or "",
                "status": appt.status,
                "fee": appt.fee,
                "paymentStatus": appt.payment_status,
                "createdAt": appt.created_at.isoformat(),
                "updatedAt": appt.updated_at.isoformat(),
            }
        )
    return out


def hydrate_appointment(db: Session, appt: Appointment) -> Dict[str, Any]:
    return hydrate_appointments(db, [appt])[0]


def hydrate_ambulance(amb: Ambulance) -> Dict[str, Any]:
    return {
        "id": amb.id,
        "staffUserId": amb.staff_user_id,
        "hospitalId": amb.hospital_id,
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
        "updatedAt": amb.updated_at.isoformat(),
    }


def emergency_active(row: EmergencyRequest) -> bool:
    end = row.emergency_qr_expires_at
    if end and end.tzinfo is None:
        end = end.replace(tzinfo=timezone.utc)
    return bool(row.emergency_qr_token and end and end > datetime.now(timezone.utc)
                and row.status not in {"CANCELLED","PATIENT_ARRIVED","CLOSED","COMPLETED","EXPIRED"})


def emergency_token(row: EmergencyRequest) -> str:
    value = row.emergency_qr_token or ""
    if value.startswith("v1."):
        return (decrypt_sensitive_json(value[3:]) or {}).get("t","")
    # Pre-migration cases remain valid only through their original expiry.
    return value


def sanitize_emergency_for_role(
    db: Session,
    row: Optional[EmergencyRequest],
    user: AuthPrincipal,
    include_decrypted_medical: bool = False,
) -> Optional[Dict[str, Any]]:
    if not row:
        return None
    hosp = db.get(Hospital, row.assigned_hospital_id) if row.assigned_hospital_id else None
    amb = db.get(Ambulance, row.assigned_ambulance_id) if row.assigned_ambulance_id else None
    assignment = (
        db.query(AmbulanceAssignment)
        .filter(AmbulanceAssignment.emergency_request_id == row.id)
        .order_by(AmbulanceAssignment.created_at.desc())
        .first()
    )

    active = emergency_active(row)
    owner = (user is not None and user.role == UserRole.PATIENT and (user.linked_patient_id or user.sub) == row.patient_id)
    # Staff must present the patient-held credential at the audited QR endpoint.
    disclose = active and owner and include_decrypted_medical
    medical = decrypt_sensitive_json(row.consent_authorized_medical_enc) if disclose else None

    return {
        "id": row.id,
        "patientId": row.patient_id,
        "patientName": row.patient_name,
        "patientLocationText": row.patient_location_text or "",
        "coordinates": {"latitude": row.latitude, "longitude": row.longitude},
        "emergencyType": row.emergency_type,
        **({"emergencyQrToken": emergency_token(row)} if disclose else {}),
        "emergencyQrExpiresAt": row.emergency_qr_expires_at.isoformat() if row.emergency_qr_expires_at else None,
        "qrActive": active,
        **({"consentAuthorizedMedical": medical} if disclose else {}),
        "assignedHospitalId": row.assigned_hospital_id,
        "assignedHospital": (
            {
                "id": hosp.id,
                "name": hosp.name,
                "address": hosp.address,
                "phone": hosp.phone,
                "coordinates": {"latitude": hosp.latitude, "longitude": hosp.longitude},
            }
            if hosp
            else None
        ),
        "assignedAmbulanceId": row.assigned_ambulance_id,
        "assignedAmbulance": (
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
                "etaMinutes": assignment.eta_minutes if assignment else None,
            }
            if amb
            else None
        ),
        "status": row.status,
        "hospitalReadinessNotes": row.hospital_readiness_notes,
        "rejectionReason": row.rejection_reason,
        "escalationCount": row.escalation_count,
        "createdAt": row.created_at.isoformat(),
        "updatedAt": row.updated_at.isoformat(),
    }
