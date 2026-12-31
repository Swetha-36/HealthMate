"""Centralized authorization checks for patient self-access, family permissions, and doctor care relationships."""
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole
from app.models.domain import (
    Appointment,
    EmergencyNotification,
    EmergencyRequest,
    FamilyAccessPermission,
    Patient,
)


def doctor_has_care_relationship(db: Session, doctor_id: Optional[str], patient_id: str) -> bool:
    if not doctor_id:
        return False
    now = datetime.now(timezone.utc)
    has_appt = (
        db.query(Appointment)
        .filter(
            Appointment.doctor_id == doctor_id,
            Appointment.patient_id == patient_id,
            Appointment.status.notin_(["Cancelled","Rejected","No Show"]),
            Appointment.appointment_date >= (now-timedelta(days=30)).date().isoformat(),
            Appointment.appointment_date <= (now+timedelta(days=7)).date().isoformat(),
        )
        .first()
        is not None
    )
    if has_appt:
        return True
    has_emergency = (
        db.query(EmergencyNotification)
        .join(EmergencyRequest, EmergencyNotification.emergency_request_id == EmergencyRequest.id)
        .filter(
            EmergencyNotification.target_role == "DOCTOR",
            EmergencyNotification.target_entity_id == doctor_id,
            EmergencyRequest.patient_id == patient_id,
            EmergencyRequest.status.notin_(["PATIENT_ARRIVED","CANCELLED","CLOSED","EXPIRED"]),
            EmergencyRequest.created_at > now-timedelta(hours=2),
        )
        .first()
        is not None
    )
    return has_emergency


def resolve_patient_access(
    db: Session,
    user: AuthPrincipal,
    target_patient_id: Optional[str] = None,
    required_permission: Optional[str] = None,
) -> Patient:
    """Resolve and verify access to a Patient profile across Patient, Caregiver, and Doctor roles."""
    own_patient_id = user.linked_patient_id or user.sub
    patient_id = target_patient_id or own_patient_id

    patient = db.get(Patient, patient_id)
    if not patient or patient.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")

    if user.role == UserRole.PATIENT:
        if patient_id == own_patient_id:
            return patient
        perm = (
            db.query(FamilyAccessPermission)
            .filter(
                FamilyAccessPermission.patient_id == patient_id,
                FamilyAccessPermission.invitation_status == "Active",
                (
                    (FamilyAccessPermission.caregiver_user_id == user.sub)
                ),
            )
            .first()
        )
        if not perm:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: No active family permission for this patient.",
            )
        from app.services.privacy import require_guardian, restricted
        if restricted() and patient.user_id:
            raise HTTPException(403,"Verified account delegation required")
        if restricted():
            require_guardian(db,user.sub,patient.full_name,patient.date_of_birth or "")
        if required_permission and not getattr(perm, required_permission, False):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Forbidden: Missing family permission '{required_permission}'.",
            )
        return patient

    if user.role == UserRole.DOCTOR:
        if required_permission and required_permission.startswith("can_manage_"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: Doctors cannot mutate patient personal management items.",
            )
        if not doctor_has_care_relationship(db, user.linked_doctor_id, patient_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: No authorized care relationship with this patient.",
            )
        return patient

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Forbidden: Role cannot access private patient medical records.",
    )
