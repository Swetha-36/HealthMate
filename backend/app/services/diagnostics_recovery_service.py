"""Business logic for Connected Diagnostics, Recovery at Home & Live OPD Queue."""
import json
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, UserRole
from app.models.diagnostics_recovery import (
    DiagnosticBooking,
    DiagnosticLab,
    OpdQueueState,
    RecoveryPlan,
)
from app.models.domain import Appointment, Doctor, Hospital, MedicalDocument, Notification
from app.schemas.diagnostics_recovery import (
    DiagnosticBookingCreateRequest,
    RecoveryPlanCreateRequest,
)
from app.services.serializers import create_id, log_audit

DIAG_STATUS_SEQUENCE = (
    "booked",
    "technician_assigned",
    "sample_collected",
    "processing",
    "report_ready",
)

SEEDED_LABS: tuple[dict[str, Any], ...] = (
    {
        "id": "lab_vijaya_jubilee",
        "name": "Vijaya Diagnostic Centre — Jubilee Hills",
        "nabl_accredited": True,
        "nabl_cert_number": "NABL-MC-2941",
        "area": "Jubilee Hills",
        "city": "Hyderabad",
        "distance_km": 1.6,
        "rating": 4.9,
        "supports_home_collection": True,
        "supports_imaging_scans": True,
        "home_collection_fee_inr": 120.0,
        "report_turnaround_hours": 8,
    },
    {
        "id": "lab_lal_banjara",
        "name": "Dr. Lal PathLabs — Banjara Hills",
        "nabl_accredited": True,
        "nabl_cert_number": "NABL-MC-3318",
        "area": "Banjara Hills",
        "city": "Hyderabad",
        "distance_km": 2.3,
        "rating": 4.8,
        "supports_home_collection": True,
        "supports_imaging_scans": False,
        "home_collection_fee_inr": 150.0,
        "report_turnaround_hours": 10,
    },
    {
        "id": "lab_apollo_madhapur",
        "name": "Apollo Diagnostics — Madhapur",
        "nabl_accredited": True,
        "nabl_cert_number": "NABL-MC-4012",
        "area": "Madhapur",
        "city": "Hyderabad",
        "distance_km": 3.1,
        "rating": 4.7,
        "supports_home_collection": True,
        "supports_imaging_scans": True,
        "home_collection_fee_inr": 100.0,
        "report_turnaround_hours": 6,
    },
    {
        "id": "lab_lucid_kondapur",
        "name": "Lucid Medical Diagnostics — Kondapur",
        "nabl_accredited": True,
        "nabl_cert_number": "NABL-MC-4887",
        "area": "Kondapur",
        "city": "Hyderabad",
        "distance_km": 4.2,
        "rating": 4.8,
        "supports_home_collection": True,
        "supports_imaging_scans": True,
        "home_collection_fee_inr": 150.0,
        "report_turnaround_hours": 12,
    },
)

BIOMARKER_TEMPLATES: dict[str, dict[str, Any]] = {
    "HBA1C": {"name": "HbA1c", "value": "6.1", "unit": "%", "refRange": "< 5.7 normal (5.7–6.4 borderline)", "flag": "borderline"},
    "FAST_GLU": {"name": "Fasting Blood Glucose", "value": "114", "unit": "mg/dL", "refRange": "70–99 mg/dL", "flag": "high"},
    "LIPID": {"name": "LDL Cholesterol", "value": "138", "unit": "mg/dL", "refRange": "< 100 mg/dL optimal", "flag": "borderline"},
    "THYROID": {"name": "TSH", "value": "2.4", "unit": "mIU/L", "refRange": "0.4–4.0 mIU/L", "flag": "normal"},
    "CBC": {"name": "Hemoglobin", "value": "12.9", "unit": "g/dL", "refRange": "12.0–15.5 g/dL", "flag": "normal"},
    "VITD": {"name": "Vitamin D (25-OH)", "value": "24", "unit": "ng/mL", "refRange": "30–100 ng/mL", "flag": "low"},
    "VITB12": {"name": "Vitamin B12", "value": "410", "unit": "pg/mL", "refRange": "200–900 pg/mL", "flag": "normal"},
}

RECOVERY_TEMPLATES: dict[str, list[dict[str, Any]]] = {
    "post_surgery": [
        {"id": "rec_1", "category": "medicine", "title": "Order discharge prescriptions", "subtitle": "Ensure pain & antibiotic course stocked for 14 days", "dueLabel": "Day 1", "completed": False, "deepLinkRoute": "Pharmacy"},
        {"id": "rec_2", "category": "vitals", "title": "Log morning & evening vitals", "subtitle": "Track temperature, BP, and pulse twice daily", "dueLabel": "Daily", "completed": False, "deepLinkRoute": "Vitals"},
        {"id": "rec_3", "category": "home_care", "title": "Arrange home nurse or physiotherapist", "subtitle": "Dressing check and guided mobility exercises", "dueLabel": "Day 2", "completed": False, "deepLinkRoute": "HomeHealthcare"},
        {"id": "rec_4", "category": "diagnostics", "title": "Book Day-7 follow-up blood panel", "subtitle": "CBC & wound healing markers before review", "dueLabel": "Day 7", "completed": False, "deepLinkRoute": "Diagnostics"},
        {"id": "rec_5", "category": "appointment", "title": "Schedule 14-day surgeon follow-up", "subtitle": "Confirm incision healing & suture review", "dueLabel": "Day 14", "completed": False, "deepLinkRoute": "Appointments"},
        {"id": "rec_6", "category": "lifestyle", "title": "Daily hydration & short indoor walk", "subtitle": "Follow hospital discharge mobility limits", "dueLabel": "Daily", "completed": False, "deepLinkRoute": None},
    ],
    "cardiac_bp": [
        {"id": "rec_1", "category": "medicine", "title": "Stock cardiac & BP maintenance medicines", "subtitle": "Confirm zero missed doses with refill tracking", "dueLabel": "Day 1", "completed": False, "deepLinkRoute": "Pharmacy"},
        {"id": "rec_2", "category": "vitals", "title": "Log seated BP & heart rate morning/night", "subtitle": "Bring 7-day trend to cardiologist review", "dueLabel": "Daily", "completed": False, "deepLinkRoute": "Vitals"},
        {"id": "rec_3", "category": "diagnostics", "title": "Schedule Lipid Profile & Electrolytes", "subtitle": "8–10 hr overnight fasting (water allowed)", "dueLabel": "Day 7", "completed": False, "deepLinkRoute": "Diagnostics"},
        {"id": "rec_4", "category": "home_care", "title": "Consider caretaker or escort for follow-up", "subtitle": "Verified companion for hospital OPD visits", "dueLabel": "Day 10", "completed": False, "deepLinkRoute": "HomeHealthcare"},
        {"id": "rec_5", "category": "appointment", "title": "Book 14-day cardiologist review", "subtitle": "Share Visit Brief & BP log trend", "dueLabel": "Day 14", "completed": False, "deepLinkRoute": "Appointments"},
        {"id": "rec_6", "category": "lifestyle", "title": "Low-sodium meals & hydration check", "subtitle": "Follow clinician diet guidance", "dueLabel": "Daily", "completed": False, "deepLinkRoute": None},
    ],
    "general_discharge": [
        {"id": "rec_1", "category": "medicine", "title": "Order discharge medicines", "subtitle": "Verify prescription attachment or callback", "dueLabel": "Day 1", "completed": False, "deepLinkRoute": "Pharmacy"},
        {"id": "rec_2", "category": "vitals", "title": "Log daily blood pressure & glucose", "subtitle": "Monitor recovery stability from home", "dueLabel": "Daily", "completed": False, "deepLinkRoute": "Vitals"},
        {"id": "rec_3", "category": "diagnostics", "title": "Book follow-up lab test", "subtitle": "Home sample collection via NABL lab", "dueLabel": "Day 5", "completed": False, "deepLinkRoute": "Diagnostics"},
        {"id": "rec_4", "category": "home_care", "title": "Arrange home caretaker support if needed", "subtitle": "Daily meals, hydration & medicine reminders", "dueLabel": "Day 2", "completed": False, "deepLinkRoute": "HomeHealthcare"},
        {"id": "rec_5", "category": "appointment", "title": "Schedule post-discharge doctor review", "subtitle": "Bring synced lab reports & discharge note", "dueLabel": "Day 10", "completed": False, "deepLinkRoute": "Appointments"},
    ],
}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_labs_seeded(db: Session) -> None:
    if db.query(DiagnosticLab.id).first():
        return
    for row in SEEDED_LABS:
        db.add(DiagnosticLab(**row))
    db.flush()


def _parse_json(raw: Optional[str], fallback: Any) -> Any:
    if not raw:
        return fallback
    try:
        return json.loads(raw)
    except Exception:
        return fallback


def _lab_out(lab: DiagnosticLab) -> dict[str, Any]:
    return {
        "id": lab.id,
        "name": lab.name,
        "nablAccredited": bool(lab.nabl_accredited),
        "nablCertNumber": lab.nabl_cert_number,
        "area": lab.area,
        "city": lab.city,
        "distanceKm": lab.distance_km,
        "rating": lab.rating,
        "supportsHomeCollection": bool(lab.supports_home_collection),
        "supportsImagingScans": bool(lab.supports_imaging_scans),
        "homeCollectionFeeInr": round(lab.home_collection_fee_inr, 2),
        "reportTurnaroundHours": lab.report_turnaround_hours,
    }


def _booking_out(b: DiagnosticBooking) -> dict[str, Any]:
    return {
        "id": b.id,
        "bookingCode": b.booking_code,
        "familyMemberId": b.family_member_id,
        "patientName": b.patient_name,
        "labId": b.lab_id,
        "labName": b.lab_name,
        "bookingType": b.booking_type,
        "tests": _parse_json(b.tests_json, []),
        "orderedByDoctor": b.ordered_by_doctor or "",
        "linkedAppointmentId": b.linked_appointment_id,
        "scheduledDate": b.scheduled_date,
        "slotTime": b.slot_time,
        "collectionAddress": b.collection_address or "",
        "technicianName": b.technician_name,
        "technicianPhone": b.technician_phone,
        "verificationOtp": b.verification_otp,
        "status": b.status,
        "totalInr": round(b.total_inr, 2),
        "reportRecordId": b.report_record_id,
        "reportSummary": _parse_json(b.report_summary_json, []),
        "reportSynced": bool(b.report_synced),
        "createdAt": b.created_at.isoformat() if b.created_at else None,
        "updatedAt": b.updated_at.isoformat() if b.updated_at else None,
    }


def _recovery_out(plan: RecoveryPlan) -> dict[str, Any]:
    checklist = _parse_json(plan.checklist_json, [])
    total = len(checklist)
    completed = sum(1 for item in checklist if item.get("completed"))
    pct = round((completed / total) * 100) if total > 0 else 0
    return {
        "id": plan.id,
        "familyMemberId": plan.family_member_id,
        "patientName": plan.patient_name,
        "title": plan.title,
        "hospitalName": plan.hospital_name or "",
        "dischargingDoctor": plan.discharging_doctor or "",
        "dischargeDate": plan.discharge_date,
        "targetDays": plan.target_days,
        "status": plan.status,
        "checklist": checklist,
        "completedCount": completed,
        "totalCount": total,
        "completionPercent": pct,
        "disclaimer": "Follow your hospital's written discharge summary and clinician instructions.",
        "createdAt": plan.created_at.isoformat() if plan.created_at else None,
        "updatedAt": plan.updated_at.isoformat() if plan.updated_at else None,
    }


def list_labs(
    db: Session,
    booking_type: Optional[str] = None,
    query: Optional[str] = None,
) -> dict[str, Any]:
    ensure_labs_seeded(db)
    db.commit()
    rows = db.query(DiagnosticLab).all()
    if booking_type == "home_collection":
        rows = [r for r in rows if r.supports_home_collection]
    elif booking_type == "centre_scan":
        rows = [r for r in rows if r.supports_imaging_scans]
    if query and query.strip():
        q = query.strip().lower()
        rows = [r for r in rows if q in r.name.lower() or q in r.area.lower() or q in r.nabl_cert_number.lower()]
    rows.sort(key=lambda r: r.distance_km)
    return {"labs": [_lab_out(r) for r in rows]}


def create_diagnostic_booking(
    db: Session,
    user: AuthPrincipal,
    payload: DiagnosticBookingCreateRequest,
) -> dict[str, Any]:
    ensure_labs_seeded(db)
    lab = db.query(DiagnosticLab).filter(DiagnosticLab.id == payload.labId).first()
    if not lab:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diagnostic lab not found.")

    subtotal = round(sum(float(t.priceInr) for t in payload.tests), 2)
    fee = round(lab.home_collection_fee_inr, 2) if payload.bookingType == "home_collection" else 0.0
    total = round(subtotal + fee, 2)
    code = f"HM-LAB-{1000 + secrets.randbelow(9000)}"
    while db.query(DiagnosticBooking.id).filter(DiagnosticBooking.booking_code == code).first():
        code = f"HM-LAB-{1000 + secrets.randbelow(9000)}"
    otp = f"{1000 + secrets.randbelow(9000)}"
    now = utcnow()

    row = DiagnosticBooking(
        id=create_id("diag"),
        booking_code=code,
        user_id=user.sub,
        family_member_id=payload.familyMemberId,
        patient_name=payload.patientName.strip(),
        lab_id=lab.id,
        lab_name=lab.name,
        booking_type=payload.bookingType,
        tests_json=json.dumps([t.model_dump() for t in payload.tests]),
        ordered_by_doctor=payload.orderedByDoctor,
        linked_appointment_id=payload.linkedAppointmentId,
        scheduled_date=payload.scheduledDate.strip(),
        slot_time=payload.slotTime.strip(),
        collection_address=payload.collectionAddress,
        technician_name="Mahesh Varma (Phlebotomist)" if payload.bookingType == "home_collection" else None,
        technician_phone="+91 98480 61124" if payload.bookingType == "home_collection" else None,
        verification_otp=otp,
        status="booked",
        total_inr=total,
        report_synced=False,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.add(
        Notification(
            id=create_id("notif"),
            user_id=user.sub,
            category="DIAGNOSTICS",
            title=f"Lab Booking {code} Confirmed",
            body=f"{lab.name} · {len(payload.tests)} test(s) scheduled for {row.scheduled_date} at {row.slot_time}.",
            related_id=row.id,
            is_read=False,
        )
    )
    db.commit()
    db.refresh(row)
    return _booking_out(row)


def list_diagnostic_bookings(
    db: Session, user: AuthPrincipal, status_filter: Optional[str] = "all"
) -> dict[str, Any]:
    q = db.query(DiagnosticBooking).filter(DiagnosticBooking.user_id == user.sub)
    if status_filter == "active":
        q = q.filter(DiagnosticBooking.status.notin_(("report_ready", "cancelled")))
    rows = q.order_by(DiagnosticBooking.created_at.desc()).all()
    return {"bookings": [_booking_out(r) for r in rows]}


def _build_biomarkers_for_tests(tests: list[dict[str, Any]]) -> list[dict[str, Any]]:
    markers = []
    for t in tests:
        code = str(t.get("code", "")).upper()
        name_l = str(t.get("name", "")).lower()
        if code in BIOMARKER_TEMPLATES:
            markers.append(BIOMARKER_TEMPLATES[code])
        elif "hba1c" in name_l:
            markers.append(BIOMARKER_TEMPLATES["HBA1C"])
        elif "glucose" in name_l or "sugar" in name_l:
            markers.append(BIOMARKER_TEMPLATES["FAST_GLU"])
        elif "lipid" in name_l or "cholesterol" in name_l:
            markers.append(BIOMARKER_TEMPLATES["LIPID"])
        elif "thyroid" in name_l or "tsh" in name_l:
            markers.append(BIOMARKER_TEMPLATES["THYROID"])
        elif "vitamin d" in name_l:
            markers.append(BIOMARKER_TEMPLATES["VITD"])
        elif "b12" in name_l:
            markers.append(BIOMARKER_TEMPLATES["VITB12"])
        else:
            markers.append(
                {
                    "name": t.get("name") or "Clinical Panel",
                    "value": "Within expected range",
                    "unit": "",
                    "refRange": "See attached report",
                    "flag": "normal",
                }
            )
    return markers or [BIOMARKER_TEMPLATES["CBC"]]


def advance_diagnostic_status(
    db: Session, user: AuthPrincipal, booking_id: str
) -> dict[str, Any]:
    row = db.query(DiagnosticBooking).filter(DiagnosticBooking.id == booking_id).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diagnostic booking not found.")
    if row.user_id != user.sub:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")
    if row.status == "cancelled":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cancelled bookings cannot advance.")
    if row.status == "report_ready":
        return _booking_out(row)

    idx = DIAG_STATUS_SEQUENCE.index(row.status)
    next_status = DIAG_STATUS_SEQUENCE[min(idx + 1, len(DIAG_STATUS_SEQUENCE) - 1)]
    now = utcnow()
    row.status = next_status
    row.updated_at = now

    if next_status == "report_ready" and not row.report_synced:
        tests = _parse_json(row.tests_json, [])
        markers = _build_biomarkers_for_tests(tests)
        row.report_summary_json = json.dumps(markers)
        row.report_synced = True

        if user.linked_patient_id:
            lab = db.query(DiagnosticLab).filter(DiagnosticLab.id == row.lab_id).first()
            test_names = ", ".join(str(t.get("name", "Test")) for t in tests)
            marker_summary = "; ".join(
                f"{m['name']}: {m['value']} {m['unit']} ({m['flag']})" for m in markers
            )
            doc = MedicalDocument(
                id=create_id("doc"),
                patient_id=user.linked_patient_id,
                uploaded_by_user_id=user.sub,
                title=f"Lab Report · {row.booking_code}",
                category="Lab Report",
                document_date=now.strftime("%Y-%m-%d"),
                hospital_or_doctor=f"{row.lab_name} ({lab.nabl_cert_number if lab else 'NABL'})",
                notes=(
                    f"Tests: {test_names}. Results: {marker_summary}. "
                    "Educational summary only — please review results with your doctor."
                ),
                file_name=f"{row.booking_code}_report.txt",
                mime_type="text/plain",
                size_bytes=len(marker_summary) + 140,
            )
            db.add(doc)
            db.flush()
            row.report_record_id = doc.id

        db.add(
            Notification(
                id=create_id("notif"),
                user_id=user.sub,
                category="LAB_REPORT_READY",
                title=f"Lab Report Ready · {row.booking_code}",
                body=f"{row.lab_name} synced your report to Health Records. Tap to review with Medmini.",
                related_id=row.id,
                is_read=False,
            )
        )

    log_audit(
        db,
        "diagnostic_booking",
        row.id,
        user.sub,
        user.role,
        f"DIAGNOSTICS_{next_status.upper()}",
        {"bookingCode": row.booking_code},
    )
    db.commit()
    db.refresh(row)
    return _booking_out(row)


def cancel_diagnostic_booking(
    db: Session, user: AuthPrincipal, booking_id: str
) -> dict[str, Any]:
    row = db.query(DiagnosticBooking).filter(DiagnosticBooking.id == booking_id).first()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Diagnostic booking not found.",
        )
    if row.user_id != user.sub:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to cancel this diagnostic booking.",
        )
    if row.status not in ("booked", "technician_assigned"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Booking cannot be cancelled once it is {row.status.replace('_', ' ')}.",
        )
    row.status = "cancelled"
    row.updated_at = utcnow()
    log_audit(
        db,
        "diagnostic_booking",
        row.id,
        user.sub,
        user.role,
        "DIAGNOSTICS_CANCELLED",
        {"bookingCode": row.booking_code},
    )
    db.commit()
    db.refresh(row)
    return _booking_out(row)


def list_recovery_plans(db: Session, user: AuthPrincipal) -> dict[str, Any]:
    rows = (
        db.query(RecoveryPlan)
        .filter(RecoveryPlan.user_id == user.sub)
        .order_by(RecoveryPlan.created_at.desc())
        .all()
    )
    return {"plans": [_recovery_out(r) for r in rows]}


def create_recovery_plan(
    db: Session, user: AuthPrincipal, payload: RecoveryPlanCreateRequest
) -> dict[str, Any]:
    if payload.checklist is not None and len(payload.checklist) > 0:
        items = [item.model_dump() for item in payload.checklist]
    else:
        tpl_key = payload.templateKey or "general_discharge"
        items = list(RECOVERY_TEMPLATES.get(tpl_key, RECOVERY_TEMPLATES["general_discharge"]))
    now = utcnow()
    row = RecoveryPlan(
        id=create_id("rec"),
        user_id=user.sub,
        family_member_id=payload.familyMemberId,
        patient_name=payload.patientName.strip(),
        title=payload.title.strip(),
        hospital_name=payload.hospitalName,
        discharging_doctor=payload.dischargingDoctor,
        discharge_date=payload.dischargeDate.strip(),
        target_days=payload.targetDays,
        status="active",
        checklist_json=json.dumps(items),
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _recovery_out(row)


def toggle_recovery_item(
    db: Session, user: AuthPrincipal, plan_id: str, item_id: str, completed: bool
) -> dict[str, Any]:
    row = db.query(RecoveryPlan).filter(RecoveryPlan.id == plan_id).first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recovery plan not found.")
    if row.user_id != user.sub:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized.")
    items = _parse_json(row.checklist_json, [])
    found = False
    for item in items:
        if item.get("id") == item_id:
            item["completed"] = bool(completed)
            found = True
            break
    if not found:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Checklist item not found.")
    row.checklist_json = json.dumps(items)
    row.status = "completed" if all(i.get("completed") for i in items) and len(items) > 0 else "active"
    row.updated_at = utcnow()
    db.commit()
    db.refresh(row)
    return _recovery_out(row)


def _resolve_opd_participant(
    db: Session, appointment_id: str, user: AuthPrincipal
) -> tuple[Appointment, str]:
    appt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found.")
    if user.role == UserRole.PATIENT.value and user.linked_patient_id == appt.patient_id:
        return appt, "patient"
    if user.role == UserRole.DOCTOR.value and user.linked_doctor_id == appt.doctor_id:
        return appt, "doctor"
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Not authorized to access this appointment OPD queue.",
    )


def _opd_out(q: OpdQueueState, appt: Appointment, db: Session) -> dict[str, Any]:
    tokens_ahead = max(0, q.patient_token - q.current_token)
    wait_minutes = tokens_ahead * q.avg_minutes_per_patient
    leave_in = max(0, wait_minutes - q.hospital_travel_minutes - 10)
    depart_dt = datetime.now() + timedelta(minutes=leave_in)
    doc = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    return {
        "id": q.id,
        "appointmentId": q.appointment_id,
        "doctorId": q.doctor_id,
        "doctorName": doc.full_name if doc else "Doctor",
        "hospitalName": q.hospital_name or "",
        "patientToken": q.patient_token,
        "currentToken": q.current_token,
        "tokensAhead": tokens_ahead,
        "avgMinutesPerPatient": q.avg_minutes_per_patient,
        "hospitalTravelMinutes": q.hospital_travel_minutes,
        "estimatedWaitMinutes": wait_minutes,
        "suggestedDepartureTime": depart_dt.strftime("%I:%M %p").lstrip("0"),
        "shouldLeaveNow": tokens_ahead > 0 and leave_in <= 5,
        "queueStatus": q.queue_status,
        "updatedAt": q.updated_at.isoformat() if q.updated_at else None,
    }


def _resolve_hospital_name(db: Session, appt: Appointment) -> str:
    if not appt.hospital_id:
        return "Hospital OPD"
    hosp = db.query(Hospital).filter(Hospital.id == appt.hospital_id).first()
    return hosp.name if hosp else "Hospital OPD"


def get_or_init_opd_queue(
    db: Session, user: AuthPrincipal, appointment_id: str
) -> dict[str, Any]:
    appt, _role = _resolve_opd_participant(db, appointment_id, user)
    row = db.query(OpdQueueState).filter(OpdQueueState.appointment_id == appt.id).first()
    if not row:
        row = OpdQueueState(
            id=create_id("opd"),
            appointment_id=appt.id,
            doctor_id=appt.doctor_id,
            hospital_name=_resolve_hospital_name(db, appt),
            patient_token=24,
            current_token=18,
            avg_minutes_per_patient=6,
            hospital_travel_minutes=12,
            queue_status="live",
            updated_at=utcnow(),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    return _opd_out(row, appt, db)


def advance_opd_queue(
    db: Session, user: AuthPrincipal, appointment_id: str
) -> dict[str, Any]:
    settings = get_settings()
    appt, role = _resolve_opd_participant(db, appointment_id, user)
    if role != "doctor" and settings.environment != "development":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the assigned doctor may advance the live OPD queue.",
        )
    row = db.query(OpdQueueState).filter(OpdQueueState.appointment_id == appt.id).first()
    if not row:
        row = OpdQueueState(
            id=create_id("opd"),
            appointment_id=appt.id,
            doctor_id=appt.doctor_id,
            hospital_name=_resolve_hospital_name(db, appt),
            patient_token=24,
            current_token=18,
            avg_minutes_per_patient=6,
            hospital_travel_minutes=12,
            queue_status="live",
            updated_at=utcnow(),
        )
        db.add(row)
        db.flush()

    row.current_token += 1
    if row.current_token >= row.patient_token:
        row.queue_status = "your_turn"
    else:
        row.queue_status = "live"
    row.updated_at = utcnow()
    db.commit()
    db.refresh(row)
    return _opd_out(row, appt, db)
