"""Doctors, availability, emergency standby alerts, appointments, and video consultation metadata."""
import secrets
from datetime import date as date_cls
from datetime import datetime, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, get_current_user, require_roles
from app.db.session import get_db
from app.models.domain import (
    Appointment,
    Doctor,
    DoctorAvailability,
    DoctorHospitalAssignment,
    EmergencyNotification,
    Hospital,
    MedicalDocument,
    Medicine,
    Notification,
    Patient,
    VideoConsultationSession,
)
from app.schemas.doctor_appointment import (
    AppointmentCancel,
    AppointmentCreate,
    AppointmentReschedule,
    DoctorAvailabilityUpdate,
    VideoSessionCreate,
    VideoSessionEnd,
)
from app.services.patient_access import doctor_has_care_relationship
from app.services.serializers import (
    create_id,
    hydrate_appointment,
    hydrate_appointments,
    hydrate_doctor,
    hydrate_doctors,
    log_audit,
)

router = APIRouter(tags=["Doctors & Appointments"])


def _parse_iso_date(value: str) -> date_cls:
    try:
        return datetime.strptime(value.strip(), "%Y-%m-%d").date()
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid date format. Expected YYYY-MM-DD.",
        ) from exc


def _video_session_out(row: VideoConsultationSession) -> dict:
    return {
        "id": row.id,
        "appointmentId": row.appointment_id,
        "doctorId": row.doctor_id,
        "patientId": row.patient_id,
        "provider": row.provider,
        "roomReference": row.room_reference,
        "providerConfigured": bool(row.provider_configured),
        "status": row.status,
        "startedAt": row.started_at.isoformat() if row.started_at else None,
        "endedAt": row.ended_at.isoformat() if row.ended_at else None,
        "notes": row.notes or "",
        "createdAt": row.created_at.isoformat(),
        "updatedAt": row.updated_at.isoformat(),
    }


@router.get("/doctors")
def list_doctors(
    q: str = Query(default=""),
    specialization: str = Query(default=""),
    medical_system: str = Query(default=""),
    role_key: str = Query(default=""),
    emergencyOnly: bool = Query(default=False),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(Doctor).filter(Doctor.deleted_at.is_(None))
    if emergencyOnly:
        query = query.filter(Doctor.emergency_available.is_(True))
    sys_low = medical_system.strip().lower()
    if sys_low and sys_low != "all":
        query = query.filter(Doctor.medical_system_key == sys_low)
    rk_low = role_key.strip().lower()
    if rk_low and rk_low != "all":
        query = query.filter(Doctor.role_key == rk_low)
    docs = hydrate_doctors(db, query.order_by(Doctor.full_name.asc()).all(), lat, lng)

    q_low = q.strip().lower()
    spec_low = specialization.strip().lower()
    if q_low:
        docs = [
            d
            for d in docs
            if q_low in f"{d['fullName']} {d['specialization']} {d.get('hospitalName') or ''}".lower()
        ]
    if spec_low and spec_low != "all":
        docs = [d for d in docs if spec_low in d["specialization"].lower()]
    total = len(docs)
    paged = docs[offset : offset + limit]
    return {"doctors": paged, "pagination": {"limit": limit, "offset": offset, "total": total}}


@router.get("/doctors/search")
def search_doctors(
    query: str = Query(default="", alias="query"),
    q: str = Query(default=""),
    consultationType: str = Query(default="All"),
    specialization: str = Query(default="All"),
    location: str = Query(default=""),
    availability: str = Query(default="All"),
    maxFee: Optional[float] = Query(default=None, ge=0),
    minRating: Optional[float] = Query(default=None, ge=0, le=5),
    maxDistanceKm: Optional[float] = Query(default=None, ge=0),
    sortBy: str = Query(default="relevance"),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    search_text = (query or q).strip().lower()
    rows = db.query(Doctor).filter(Doctor.deleted_at.is_(None)).all()
    today_iso = datetime.now(timezone.utc).date().isoformat()
    booked_today = {
        (a.doctor_id, a.appointment_time)
        for a in db.query(Appointment)
        .filter(Appointment.appointment_date == today_iso, Appointment.status != "Cancelled")
        .all()
    }

    results = []
    for doc in hydrate_doctors(db, rows, lat, lng):
        if consultationType != "All" and consultationType not in (doc.get("consultationTypes") or []):
            continue
        if specialization != "All" and specialization.strip().lower() != doc["specialization"].lower():
            continue
        if location.strip():
            loc_hay = f"{doc.get('city') or ''} {doc.get('area') or ''} {doc.get('hospitalAddress') or ''} {doc.get('hospitalName') or ''}".lower()
            if location.strip().lower() not in loc_hay:
                continue

        eff_fee = (
            doc["videoFee"]
            if consultationType == "Video"
            else (doc["inPersonFee"] if consultationType == "In-Person" else min(doc["inPersonFee"], doc["videoFee"]))
        )
        if maxFee is not None and maxFee > 0 and eff_fee > maxFee:
            continue
        if minRating is not None and minRating > 0 and (doc.get("rating") or 0) < minRating:
            continue
        dist_km = doc.get("distanceKm")
        if maxDistanceKm is not None and maxDistanceKm > 0 and dist_km is not None and dist_km > maxDistanceKm:
            continue

        hay = f"{doc['fullName']} {doc['specialization']} {doc.get('about') or ''} {doc.get('hospitalName') or ''}".lower()
        relevance = 1 if (not search_text or all(tok in hay for tok in search_text.split())) else 0
        if search_text and relevance == 0:
            continue

        template = doc.get("videoSlotTemplate") if consultationType == "Video" else doc.get("slotTemplate")
        open_today = [s for s in (template or []) if (doc["id"], s) not in booked_today]
        if availability == "Today" and (not open_today or today_iso in (doc.get("unavailableDates") or [])):
            continue

        results.append(
            {
                **doc,
                "effectiveFee": eff_fee,
                "relevanceScore": relevance,
                "openSlotsToday": open_today,
            }
        )

    if sortBy == "rating":
        results.sort(key=lambda d: (-(d.get("rating") or 0), -(d.get("reviewCount") or 0)))
    elif sortBy == "experience":
        results.sort(key=lambda d: -(d.get("experienceYears") or 0))
    elif sortBy == "fee_asc":
        results.sort(key=lambda d: d.get("effectiveFee") or 0)
    elif sortBy == "distance":
        results.sort(key=lambda d: d["distanceKm"] if d.get("distanceKm") is not None else 999999.0)
    else:
        results.sort(key=lambda d: (-(d.get("relevanceScore") or 0), -(d.get("rating") or 0)))

    total = len(results)
    return {
        "doctors": results[offset : offset + limit],
        "pagination": {"limit": limit, "offset": offset, "total": total},
    }


@router.get("/doctors/{doctor_id}/availability")
def get_doctor_availability(
    doctor_id: str,
    date: Optional[str] = Query(default=None),
    consultationType: str = Query(default="In-Person"),
    db: Session = Depends(get_db),
):
    doc = db.get(Doctor, doctor_id)
    if not doc or doc.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")

    now = datetime.now(ZoneInfo("Asia/Kolkata"))
    target_date = _parse_iso_date(date) if date else now.date()
    date_iso = target_date.isoformat()

    avail = db.query(DoctorAvailability).filter(DoctorAvailability.doctor_id == doctor_id).first()
    unavailable_dates = set(avail.unavailable_dates or []) if avail else set()
    template = (
        (avail.video_slot_template if consultationType == "Video" else avail.slot_template)
        if avail
        else (["09:30", "13:00", "17:00"] if consultationType == "Video" else ["09:00", "10:30", "14:00", "16:00"])
    )

    booked_rows = (
        db.query(Appointment)
        .filter(
            Appointment.doctor_id == doctor_id,
            Appointment.appointment_date == date_iso,
            Appointment.status != "Cancelled",
        )
        .all()
    )
    booked_times = {r.appointment_time for r in booked_rows}
    link = db.query(DoctorHospitalAssignment).filter_by(
        doctor_id=doctor_id, hospital_id=avail.hospital_id, status="Active"
    ).first() if avail else None
    is_day_blocked = (
        date_iso in unavailable_dates or target_date < now.date() or not avail or not link
        or target_date.isoweekday() % 7 not in link.working_days
        or consultationType not in avail.consultation_types
        or (target_date == now.date() and avail.current_status == "Off Duty")
    )

    slots = []
    available_slots = []
    for slot_time in template:
        is_booked = slot_time in booked_times
        is_available = not is_day_blocked and not is_booked and (target_date > now.date() or slot_time > now.strftime("%H:%M"))
        slots.append({"time": slot_time, "available": is_available, "booked": is_booked})
        if is_available:
            available_slots.append(slot_time)

    return {
        "doctorId": doctor_id,
        "date": date_iso,
        "consultationType": consultationType,
        "currentStatus": avail.current_status if avail else "Available",
        "unavailableDate": is_day_blocked,
        "slots": slots,
        "availableSlots": available_slots,
    }


@router.get("/doctors/{doctor_id}")
def get_doctor(
    doctor_id: str,
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    db: Session = Depends(get_db),
):
    doc = db.get(Doctor, doctor_id)
    if not doc or doc.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")
    return {"doctor": hydrate_doctor(db, doc, lat, lng)}


@router.put("/doctors/{doctor_id}/availability")
def update_doctor_availability(
    doctor_id: str,
    payload: DoctorAvailabilityUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.DOCTOR, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    if user.role == UserRole.HOSPITAL_ADMIN and not db.query(DoctorHospitalAssignment).filter_by(
        doctor_id=doctor_id, hospital_id=user.linked_hospital_id, status="Active").first():
        raise HTTPException(403, "Hospital assignment mismatch")
    if user.role == UserRole.DOCTOR and user.linked_doctor_id and user.linked_doctor_id != doctor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden: Cannot edit another doctor.")
    doc = db.get(Doctor, doctor_id)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")

    avail = db.query(DoctorAvailability).filter(DoctorAvailability.doctor_id == doctor_id).first()
    if not avail:
        avail = DoctorAvailability(id=create_id("dav"), doctor_id=doctor_id)
        db.add(avail)

    if payload.consultationTypes is not None:
        if len(payload.consultationTypes) == 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="At least one consultation mode is required.")
        avail.consultation_types = payload.consultationTypes
    if payload.slotTemplate is not None:
        avail.slot_template = payload.slotTemplate
    if payload.videoSlotTemplate is not None:
        avail.video_slot_template = payload.videoSlotTemplate
    if payload.unavailableDates is not None:
        avail.unavailable_dates = payload.unavailableDates
    if payload.currentStatus is not None:
        avail.current_status = payload.currentStatus
    if payload.emergencyAvailable is not None:
        doc.emergency_available = payload.emergencyAvailable

    db.commit()
    db.refresh(doc)
    return {"doctor": hydrate_doctor(db, doc)}


@router.get("/doctor-portal/{doctor_id}/emergency-notifications")
def get_doctor_emergency_notifications(
    doctor_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.DOCTOR, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    if user.role == UserRole.DOCTOR and user.linked_doctor_id != doctor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden: Cannot read another doctor's alerts.")
    rows = (
        db.query(EmergencyNotification)
        .filter(
            EmergencyNotification.target_role == "DOCTOR",
            EmergencyNotification.target_entity_id == doctor_id,
        )
        .order_by(EmergencyNotification.created_at.desc())
        .limit(20)
        .all()
    )
    return {
        "notifications": [
            {
                "id": n.id,
                "emergencyRequestId": n.emergency_request_id,
                "title": n.title,
                "body": n.body,
                "deliveryStatus": n.delivery_status,
                "readAt": n.read_at.isoformat() if n.read_at else None,
                "createdAt": n.created_at.isoformat(),
            }
            for n in rows
        ]
    }


@router.get("/doctor-portal/{doctor_id}/appointments")
def get_doctor_appointments(
    doctor_id: str,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: AuthPrincipal = Depends(require_roles(UserRole.DOCTOR, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    if user.role == UserRole.HOSPITAL_ADMIN and not db.query(DoctorHospitalAssignment).filter_by(
        doctor_id=doctor_id, hospital_id=user.linked_hospital_id, status="Active").first():
        raise HTTPException(403, "Hospital assignment mismatch")
    if user.role == UserRole.DOCTOR and user.linked_doctor_id and user.linked_doctor_id != doctor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden: Cannot view another clinician's schedule.")
    base_q = db.query(Appointment).filter(Appointment.doctor_id == doctor_id)
    total = base_q.count()
    rows = (
        base_q.order_by(Appointment.appointment_date.asc(), Appointment.appointment_time.asc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {
        "appointments": hydrate_appointments(db, rows),
        "pagination": {"limit": limit, "offset": offset, "total": total},
    }


@router.get("/doctor-portal/{doctor_id}/patients/{patient_id}")
def get_authorized_patient_clinical_summary(
    doctor_id: str,
    patient_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.DOCTOR, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    if user.role!=UserRole.DOCTOR:
        raise HTTPException(403,"Clinical access requires an assigned clinician")
    if user.role == UserRole.DOCTOR and user.linked_doctor_id and user.linked_doctor_id != doctor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden: Clinician mismatch.")
    if not doctor_has_care_relationship(db, doctor_id, patient_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Doctor has no authorized appointment or emergency care relationship with this patient.",
        )
    pat = db.get(Patient, patient_id)
    if not pat or pat.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient not found.")

    meds = (
        db.query(Medicine)
        .filter(Medicine.patient_id == patient_id, Medicine.deleted_at.is_(None), Medicine.status == "Active")
        .all()
    )
    docs = (
        db.query(MedicalDocument)
        .filter(MedicalDocument.patient_id == patient_id, MedicalDocument.deleted_at.is_(None))
        .order_by(MedicalDocument.created_at.desc())
        .limit(20)
        .all()
    )
    appts = (
        db.query(Appointment)
        .filter(Appointment.doctor_id == doctor_id, Appointment.patient_id == patient_id)
        .order_by(Appointment.appointment_date.desc())
        .all()
    )
    if pat.user_id:
        from app.services.privacy import record
        record(db,pat.user_id,user.sub,"DISCLOSURE","clinical_summary","Doctor",{"doctor":doctor_id})
    log_audit(db, "patient", patient_id, user.sub, user.role.value, "DOCTOR_CLINICAL_SUMMARY_VIEWED", {"doctorId": doctor_id})
    db.commit()
    return {
        "patient": {
            "id": pat.id,
            "fullName": pat.full_name,
            "dateOfBirth": pat.date_of_birth or "",
            "gender": pat.gender or "",
            "bloodGroup": pat.blood_group or "",
            "allergies": pat.allergies or "",
            "conditions": pat.conditions or "",
            "emergencyInstructions": pat.emergency_instructions or "",
        },
        "activeMedicines": [
            {
                "id": m.id,
                "name": m.name,
                "dosage": m.dosage,
                "frequency": m.frequency,
                "foodInstruction": m.food_instruction,
            }
            for m in meds
        ],
        "recentDocuments": [
            {
                "id": d.id,
                "title": d.title,
                "category": d.category,
                "documentDate": d.document_date or "",
                "fileName": d.file_name,
            }
            for d in docs
        ],
        "appointments": hydrate_appointments(db, appts),
    }


@router.get("/appointments")
def list_appointments(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Appointment)
    if user.role == UserRole.PATIENT:
        patient_id = user.linked_patient_id or user.sub
        query = query.filter(Appointment.patient_id == patient_id)
    elif user.role == UserRole.DOCTOR and user.linked_doctor_id:
        query = query.filter(Appointment.doctor_id == user.linked_doctor_id)
    elif user.role == UserRole.HOSPITAL_ADMIN and user.linked_hospital_id:
        query = query.filter(Appointment.hospital_id == user.linked_hospital_id)
    else:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden for this role.")

    total = query.count()
    rows = (
        query.order_by(Appointment.appointment_date.asc(), Appointment.appointment_time.asc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {
        "appointments": hydrate_appointments(db, rows),
        "pagination": {"limit": limit, "offset": offset, "total": total},
    }


def _validate_slot(db, doctor_id, hospital_id, day, clock, mode):
    local = ZoneInfo("Asia/Kolkata")
    try:
        when = datetime.strptime(f"{day} {clock}", "%Y-%m-%d %H:%M").replace(tzinfo=local)
    except ValueError:
        raise HTTPException(422, "Invalid appointment time")
    if when.strftime("%H:%M") != clock or when <= datetime.now(local):
        raise HTTPException(400, "Choose a future slot")
    link = db.query(DoctorHospitalAssignment).filter_by(
        doctor_id=doctor_id, hospital_id=hospital_id, status="Active"
    ).first()
    hours = db.query(DoctorAvailability).filter_by(doctor_id=doctor_id, hospital_id=hospital_id).first()
    if not link or not hours or mode not in hours.consultation_types:
        raise HTTPException(409, "Doctor or consultation type unavailable")
    slots = hours.video_slot_template if mode == "Video" else hours.slot_template
    if (when.isoweekday() % 7 not in link.working_days or day in hours.unavailable_dates
            or clock not in slots or hours.current_status == "Off Duty" and when.date() == datetime.now(local).date()):
        raise HTTPException(409, "Slot unavailable")


@router.post("/appointments", status_code=status.HTTP_201_CREATED)
def book_appointment(
    payload: AppointmentCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    doc = db.get(Doctor, payload.doctorId)
    if not doc or doc.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")

    parsed_date = _parse_iso_date(payload.date)
    if parsed_date < datetime.now(timezone.utc).date():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot book an appointment in the past.")

    clean_date = parsed_date.isoformat()
    clean_time = payload.time.strip()
    avail = db.query(DoctorAvailability).filter(DoctorAvailability.doctor_id == payload.doctorId).first()
    if avail and clean_date in (avail.unavailable_dates or []):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Doctor is unavailable on the selected date.")

    conflict = (
        db.query(Appointment)
        .filter(
            Appointment.doctor_id == payload.doctorId,
            Appointment.appointment_date == clean_date,
            Appointment.appointment_time == clean_time,
            Appointment.status != "Cancelled",
        )
        .first()
    )
    if conflict:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This time slot is already booked. Please select another slot.",
        )

    doc_hydrated = hydrate_doctor(db, doc)
    hospital_id = payload.hospitalId or doc_hydrated.get("hospitalId")
    if hospital_id and not db.get(Hospital, hospital_id):
        hospital_id = None

    _validate_slot(db, doc.id, hospital_id, clean_date, clean_time, payload.consultationType)
    fee = (
        doc.video_fee if payload.consultationType == "Video" else doc.in_person_fee
    )
    payment_status = (
        "Pending"
        if payload.paymentMode == "PAY_NOW"
        else ("Pay at Clinic" if payload.consultationType == "In-Person" else "Pending")
    )
    patient_id = user.linked_patient_id or user.sub
    booking_code = f"MC-{secrets.token_hex(3).upper()}"

    appt = Appointment(
        id=create_id("appt"),
        booking_code=booking_code,
        patient_id=patient_id,
        patient_name=user.full_name,
        doctor_id=doc.id,
        hospital_id=hospital_id,
        appointment_date=clean_date,
        appointment_time=clean_time,
        consultation_type=payload.consultationType,
        reason=payload.reason.strip(),
        status="Upcoming",
        fee=float(fee),
        payment_status=payment_status,
    )
    db.add(appt)
    db.add(
        Notification(
            id=create_id("notif"),
            user_id=user.sub,
            category="APPOINTMENT",
            title="Appointment Confirmed",
            body=f"Booked with {doc.full_name} on {appt.appointment_date} at {appt.appointment_time}.",
            related_id=appt.id,
        )
    )
    log_audit(db, "appointment", appt.id, user.sub, user.role.value, "APPOINTMENT_BOOKED", {"doctorId": doc.id})
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This time slot is already booked. Please select another slot.",
        ) from exc
    db.refresh(appt)
    return {"appointment": hydrate_appointment(db, appt)}


@router.post("/appointments/{appt_id}/reschedule")
def reschedule_appointment(
    appt_id: str,
    payload: AppointmentReschedule,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    appt = db.get(Appointment, appt_id)
    if not appt or appt.patient_id != (user.linked_patient_id or user.sub):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")

    parsed_date = _parse_iso_date(payload.date)
    if parsed_date < datetime.now(timezone.utc).date():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot reschedule an appointment to the past.")
    clean_date = parsed_date.isoformat()
    clean_time = payload.time.strip()

    conflict = (
        db.query(Appointment)
        .filter(
            Appointment.id != appt_id,
            Appointment.doctor_id == appt.doctor_id,
            Appointment.appointment_date == clean_date,
            Appointment.appointment_time == clean_time,
            Appointment.status != "Cancelled",
        )
        .first()
    )
    if conflict:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Requested reschedule slot is unavailable.")

    if appt.status != "Upcoming":
        raise HTTPException(409, "Appointment cannot be rescheduled")
    _validate_slot(db, appt.doctor_id, appt.hospital_id, clean_date, clean_time, payload.consultationType or appt.consultation_type)
    appt.appointment_date = clean_date
    appt.appointment_time = clean_time
    if payload.consultationType:
        appt.consultation_type = payload.consultationType
    if payload.reason is not None:
        appt.reason = payload.reason.strip()
    appt.status = "Upcoming"
    log_audit(db, "appointment", appt.id, user.sub, user.role.value, "APPOINTMENT_RESCHEDULED", {"date": clean_date, "time": clean_time})
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Requested reschedule slot is unavailable.") from exc
    db.refresh(appt)
    return {"appointment": hydrate_appointment(db, appt)}


@router.post("/appointments/{appt_id}/cancel")
def cancel_appointment(
    appt_id: str,
    payload: AppointmentCancel = AppointmentCancel(),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    appt = db.get(Appointment, appt_id)
    if not appt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")
    if user.role == UserRole.PATIENT and appt.patient_id != (user.linked_patient_id or user.sub):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")
    appt.status = "Cancelled"
    log_audit(db, "appointment", appt.id, user.sub, user.role.value, "APPOINTMENT_CANCELLED", {})
    db.commit()
    db.refresh(appt)
    return {"appointment": hydrate_appointment(db, appt)}


@router.post("/appointments/{appt_id}/complete")
def complete_appointment(
    appt_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.DOCTOR, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    appt = db.get(Appointment, appt_id)
    if not appt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")
    if user.role == UserRole.DOCTOR and user.linked_doctor_id and appt.doctor_id != user.linked_doctor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")
    appt.status = "Completed"
    db.commit()
    db.refresh(appt)
    return {"appointment": hydrate_appointment(db, appt)}


# ---------------------------------------------------------------------------
# Video Consultation Metadata (honest unconfigured provider boundary)
# ---------------------------------------------------------------------------


@router.get("/video-consultations")
def list_video_consultations(
    appointmentId: Optional[str] = Query(default=None),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    query = db.query(VideoConsultationSession)
    if user.role == UserRole.PATIENT:
        query = query.filter(VideoConsultationSession.patient_id == (user.linked_patient_id or user.sub))
    elif user.role == UserRole.DOCTOR:
        if not user.linked_doctor_id:
            return {"sessions": []}
        query = query.filter(VideoConsultationSession.doctor_id == user.linked_doctor_id)
    if appointmentId:
        query = query.filter(VideoConsultationSession.appointment_id == appointmentId)
    rows = query.order_by(VideoConsultationSession.created_at.desc()).limit(50).all()
    return {"sessions": [_video_session_out(r) for r in rows]}


@router.post("/video-consultations", status_code=status.HTTP_201_CREATED)
def create_or_get_video_consultation(
    payload: VideoSessionCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    appt = db.get(Appointment, payload.appointmentId)
    if not appt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")
    if user.role == UserRole.PATIENT and appt.patient_id != (user.linked_patient_id or user.sub):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")
    if user.role == UserRole.DOCTOR and user.linked_doctor_id != appt.doctor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")

    existing = (
        db.query(VideoConsultationSession)
        .filter(VideoConsultationSession.appointment_id == appt.id)
        .first()
    )
    if existing:
        return {"session": _video_session_out(existing), "providerConfigured": False}

    row = VideoConsultationSession(
        id=create_id("vid"),
        appointment_id=appt.id,
        doctor_id=appt.doctor_id,
        patient_id=appt.patient_id,
        provider="unconfigured",
        room_reference=f"hm_room_{appt.booking_code.lower()}_{secrets.token_hex(3)}",
        provider_configured=False,
        status="ProviderUnconfigured",
        notes=payload.notes,
    )
    db.add(row)
    log_audit(db, "video_consultation", row.id, user.sub, user.role.value, "VIDEO_SESSION_CREATED", {"appointmentId": appt.id})
    db.commit()
    db.refresh(row)
    return {"session": _video_session_out(row), "providerConfigured": False}


@router.post("/video-consultations/{session_id}/end")
def end_video_consultation(
    session_id: str,
    payload: VideoSessionEnd = VideoSessionEnd(),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT, UserRole.DOCTOR)),
    db: Session = Depends(get_db),
):
    row = db.get(VideoConsultationSession, session_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video session not found.")
    if user.role == UserRole.PATIENT and row.patient_id != (user.linked_patient_id or user.sub):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")
    if user.role == UserRole.DOCTOR and user.linked_doctor_id != row.doctor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")

    row.status = "Ended"
    row.ended_at = datetime.now(timezone.utc)
    if payload.notes is not None:
        row.notes = payload.notes
    log_audit(db, "video_consultation", row.id, user.sub, user.role.value, "VIDEO_SESSION_ENDED", {})
    db.commit()
    db.refresh(row)
    return {"session": _video_session_out(row)}
