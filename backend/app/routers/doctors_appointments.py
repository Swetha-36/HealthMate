"""Doctors, availability, emergency standby alerts, and appointments router."""
import secrets
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, get_current_user, require_roles
from app.models.domain import (
    Appointment,
    Doctor,
    DoctorAvailability,
    EmergencyNotification,
    Hospital,
    Notification,
)
from app.db.session import get_db
from app.schemas.doctor_appointment import (
    AppointmentCancel,
    AppointmentCreate,
    AppointmentReschedule,
    DoctorAvailabilityUpdate,
)
from app.services.serializers import create_id, hydrate_appointment, hydrate_doctor, log_audit

router = APIRouter(tags=["Doctors & Appointments"])


@router.get("/doctors")
def list_doctors(
    q: str = Query(default=""),
    specialization: str = Query(default=""),
    emergencyOnly: bool = Query(default=False),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    db: Session = Depends(get_db),
):
    query = db.query(Doctor)
    if emergencyOnly:
        query = query.filter(Doctor.emergency_available.is_(True))
    docs = [hydrate_doctor(db, d, lat, lng) for d in query.order_by(Doctor.full_name.asc()).all()]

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
    return {"doctors": docs}


@router.get("/doctors/{doctor_id}")
def get_doctor(
    doctor_id: str,
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    db: Session = Depends(get_db),
):
    doc = db.get(Doctor, doctor_id)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")
    return {"doctor": hydrate_doctor(db, doc, lat, lng)}


@router.put("/doctors/{doctor_id}/availability")
def update_doctor_availability(
    doctor_id: str,
    payload: DoctorAvailabilityUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.DOCTOR, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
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
    user: AuthPrincipal = Depends(require_roles(UserRole.DOCTOR, UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    if user.role == UserRole.DOCTOR and user.linked_doctor_id and user.linked_doctor_id != doctor_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden: Cannot view another clinician's schedule.")
    rows = (
        db.query(Appointment)
        .filter(Appointment.doctor_id == doctor_id)
        .order_by(Appointment.appointment_date.asc(), Appointment.appointment_time.asc())
        .all()
    )
    return {"appointments": [hydrate_appointment(db, a) for a in rows]}


@router.get("/appointments")
def list_appointments(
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

    rows = query.order_by(Appointment.appointment_date.asc(), Appointment.appointment_time.asc()).all()
    return {"appointments": [hydrate_appointment(db, a) for a in rows]}


@router.post("/appointments", status_code=status.HTTP_201_CREATED)
def book_appointment(
    payload: AppointmentCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    doc = db.get(Doctor, payload.doctorId)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doctor not found.")

    conflict = (
        db.query(Appointment)
        .filter(
            Appointment.doctor_id == payload.doctorId,
            Appointment.appointment_date == payload.date.strip(),
            Appointment.appointment_time == payload.time.strip(),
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

    fee = payload.fee if payload.fee is not None else (
        doc.video_fee if payload.consultationType == "Video" else doc.in_person_fee
    )
    payment_status = (
        "Paid"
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
        appointment_date=payload.date.strip(),
        appointment_time=payload.time.strip(),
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
    db.commit()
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

    conflict = (
        db.query(Appointment)
        .filter(
            Appointment.id != appt_id,
            Appointment.doctor_id == appt.doctor_id,
            Appointment.appointment_date == payload.date.strip(),
            Appointment.appointment_time == payload.time.strip(),
            Appointment.status != "Cancelled",
        )
        .first()
    )
    if conflict:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Requested reschedule slot is unavailable.")

    appt.appointment_date = payload.date.strip()
    appt.appointment_time = payload.time.strip()
    if payload.consultationType:
        appt.consultation_type = payload.consultationType
    if payload.reason is not None:
        appt.reason = payload.reason.strip()
    appt.status = "Upcoming"
    db.commit()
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
    log_audit(db, "appointment", appt.id, user.sub, user.role.value, "APPOINTMENT_CANCELLED", {"reason": payload.reason})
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
