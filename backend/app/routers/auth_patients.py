"""Authentication, role management, patient profiles, and user notifications."""
from datetime import datetime, timezone
import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, UserRole, get_current_user, require_roles
from app.core.rate_limit import limiter
from app.core.security import create_access_token, hash_password, verify_password
from app.models.domain import Ambulance, Hospital, HospitalBed, Notification, Patient, User
from app.db.session import get_db
from app.db.spatial import to_wkt_point
from app.schemas.auth import EmergencyConsentUpdate, LoginRequest, PatientProfileUpdate, RegisterRequest
from app.services.serializers import create_id, log_audit

router = APIRouter(tags=["Authentication & Patients"])
settings = get_settings()


def _user_out(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "role": user.role,
        "fullName": user.full_name,
        "phone": user.phone or "",
        "linkedPatientId": user.linked_patient_id,
        "linkedDoctorId": user.linked_doctor_id,
        "linkedHospitalId": user.linked_hospital_id,
        "linkedAmbulanceId": user.linked_ambulance_id,
    }


def _patient_out(pat: Patient) -> dict:
    return {
        "id": pat.id,
        "fullName": pat.full_name,
        "dateOfBirth": pat.date_of_birth or "",
        "gender": pat.gender or "",
        "phone": pat.phone or "",
        "email": pat.email or "",
        "photoUri": pat.photo_uri,
        "bloodGroup": pat.blood_group or "",
        "height": pat.height_cm or "",
        "weight": pat.weight_kg or "",
        "address": pat.address or "",
        "emergencyContactName": pat.emergency_contact_name or "",
        "emergencyContactRelation": pat.emergency_contact_relation or "",
        "emergencyContactPhone": pat.emergency_contact_phone or "",
        "allergies": pat.allergies or "",
        "conditions": pat.conditions or "",
        "emergencyInstructions": pat.emergency_instructions or "",
        "updatedAt": pat.updated_at.isoformat(),
    }


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.rate_limit_auth)
def register(request: Request, payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists.")

    user_id = create_id("usr")
    linked_patient_id = create_id("pat") if payload.role == UserRole.PATIENT.value else None
    linked_hospital_id = payload.hospitalId
    linked_ambulance_id = payload.ambulanceId

    if payload.role == UserRole.HOSPITAL_ADMIN.value and not linked_hospital_id and payload.hospitalName:
        lat = payload.latitude if payload.latitude is not None else 39.8
        lng = payload.longitude if payload.longitude is not None else -89.64
        linked_hospital_id = create_id("hosp")
        hosp = Hospital(
            id=linked_hospital_id,
            name=payload.hospitalName.strip(),
            address=(payload.hospitalAddress or "Address pending update").strip(),
            city=(payload.city or "Springfield").strip(),
            area=(payload.area or "").strip(),
            pin_code=(payload.pinCode or "").strip(),
            latitude=lat,
            longitude=lng,
            location=to_wkt_point(lat, lng),
            phone=payload.phone or "+1 (555) 000-0000",
            email=email,
            operating_hours="Open 24 Hours",
            is_open=True,
            emergency_available=True,
        )
        db.add(hosp)
        db.flush()
        for cat in ("ICU", "General", "Emergency"):
            db.add(
                HospitalBed(
                    id=create_id("bed"),
                    hospital_id=linked_hospital_id,
                    category=cat,
                    total_beds=0,
                    occupied_beds=0,
                    available_beds=0,
                )
            )

    if payload.role == UserRole.AMBULANCE_STAFF.value and not linked_ambulance_id and payload.vehicleNumber:
        linked_ambulance_id = create_id("amb")
        db.add(
            Ambulance(
                id=linked_ambulance_id,
                hospital_id=linked_hospital_id,
                vehicle_number=payload.vehicleNumber.strip().upper(),
                driver_name=payload.fullName.strip(),
                driver_phone=payload.phone or "+1 (555) 000-0000",
                category=payload.category or "Basic Life Support",
                availability_status="Available",
            )
        )
        db.flush()

    user = User(
        id=user_id,
        email=email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        full_name=payload.fullName.strip(),
        phone=payload.phone.strip(),
        linked_patient_id=linked_patient_id,
        linked_hospital_id=linked_hospital_id,
        linked_ambulance_id=linked_ambulance_id,
        active=True,
    )
    db.add(user)
    db.flush()

    if linked_hospital_id and payload.role == UserRole.HOSPITAL_ADMIN.value:
        hosp = db.get(Hospital, linked_hospital_id)
        if hosp and not hosp.admin_user_id:
            hosp.admin_user_id = user.id

    if linked_ambulance_id and payload.role == UserRole.AMBULANCE_STAFF.value:
        amb = db.get(Ambulance, linked_ambulance_id)
        if amb and not amb.staff_user_id:
            amb.staff_user_id = user.id

    if linked_patient_id:
        db.add(
            Patient(
                id=linked_patient_id,
                user_id=user.id,
                full_name=user.full_name,
                phone=user.phone,
                email=user.email,
                qr_access_token=f"MC-QR-{secrets.token_hex(4).upper()}",
            )
        )

    log_audit(db, "user", user.id, user.id, user.role, "USER_REGISTERED", {"email": email})
    db.commit()
    db.refresh(user)

    token = create_access_token(
        {
            "sub": user.id,
            "email": user.email,
            "role": user.role,
            "full_name": user.full_name,
            "linked_patient_id": user.linked_patient_id,
            "linked_doctor_id": user.linked_doctor_id,
            "linked_hospital_id": user.linked_hospital_id,
            "linked_ambulance_id": user.linked_ambulance_id,
        }
    )
    return {"token": token, "user": _user_out(user)}


@router.post("/auth/login")
@limiter.limit(settings.rate_limit_auth)
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email, User.active.is_(True)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    token = create_access_token(
        {
            "sub": user.id,
            "email": user.email,
            "role": user.role,
            "full_name": user.full_name,
            "linked_patient_id": user.linked_patient_id,
            "linked_doctor_id": user.linked_doctor_id,
            "linked_hospital_id": user.linked_hospital_id,
            "linked_ambulance_id": user.linked_ambulance_id,
        }
    )
    return {"token": token, "user": _user_out(user)}


@router.get("/auth/me")
def get_me(user: AuthPrincipal = Depends(get_current_user), db: Session = Depends(get_db)):
    db_user = db.get(User, user.sub)
    return {
        "user": _user_out(db_user)
        if db_user
        else {
            "id": user.sub,
            "email": user.email,
            "role": user.role.value,
            "fullName": user.full_name,
            "linkedPatientId": user.linked_patient_id,
            "linkedDoctorId": user.linked_doctor_id,
            "linkedHospitalId": user.linked_hospital_id,
            "linkedAmbulanceId": user.linked_ambulance_id,
        }
    }


@router.get("/patients/me")
def get_my_patient_profile(
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    pat_id = user.linked_patient_id or user.sub
    pat = db.get(Patient, pat_id)
    if not pat:
        pat = Patient(id=pat_id, user_id=user.sub, full_name=user.full_name, email=user.email)
        db.add(pat)
        db.commit()
        db.refresh(pat)
    return _patient_out(pat)


@router.put("/patients/me")
def update_my_patient_profile(
    payload: PatientProfileUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    pat_id = user.linked_patient_id or user.sub
    pat = db.get(Patient, pat_id)
    if not pat:
        pat = Patient(id=pat_id, user_id=user.sub, full_name=payload.fullName or user.full_name)
        db.add(pat)

    field_map = {
        "fullName": "full_name",
        "dateOfBirth": "date_of_birth",
        "gender": "gender",
        "phone": "phone",
        "email": "email",
        "photoUri": "photo_uri",
        "bloodGroup": "blood_group",
        "height": "height_cm",
        "weight": "weight_kg",
        "address": "address",
        "emergencyContactName": "emergency_contact_name",
        "emergencyContactRelation": "emergency_contact_relation",
        "emergencyContactPhone": "emergency_contact_phone",
        "allergies": "allergies",
        "conditions": "conditions",
        "emergencyInstructions": "emergency_instructions",
    }
    updates = payload.model_dump(exclude_unset=True)
    for k, col in field_map.items():
        if k in updates:
            setattr(pat, col, updates[k])

    log_audit(db, "patient", pat_id, user.sub, user.role.value, "PATIENT_PROFILE_UPDATED", {"fields": list(updates.keys())})
    db.commit()
    db.refresh(pat)
    return _patient_out(pat)


@router.put("/patients/me/emergency-consent")
def update_emergency_qr_consent(
    payload: EmergencyConsentUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    pat_id = user.linked_patient_id or user.sub
    pat = db.get(Patient, pat_id)
    if not pat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patient profile not found.")
    if payload.consentGranted is not None:
        pat.qr_consent_granted = payload.consentGranted
    if payload.includeAllergiesAndConditions is not None:
        pat.qr_include_allergies = payload.includeAllergiesAndConditions
    if payload.includeEmergencyContact is not None:
        pat.qr_include_emergency_contact = payload.includeEmergencyContact
    if payload.includeInstructions is not None:
        pat.qr_include_instructions = payload.includeInstructions
    if payload.rotateToken or not pat.qr_access_token:
        pat.qr_access_token = f"MC-QR-{secrets.token_hex(4).upper()}"

    log_audit(db, "patient", pat_id, user.sub, user.role.value, "QR_CONSENT_UPDATED", {"consentGranted": pat.qr_consent_granted})
    db.commit()
    db.refresh(pat)
    return {
        "consentGranted": pat.qr_consent_granted,
        "includeAllergiesAndConditions": pat.qr_include_allergies,
        "includeEmergencyContact": pat.qr_include_emergency_contact,
        "includeInstructions": pat.qr_include_instructions,
        "accessToken": pat.qr_access_token,
    }


@router.get("/notifications")
def list_notifications(user: AuthPrincipal = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == user.sub)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    return {
        "notifications": [
            {
                "id": n.id,
                "category": n.category,
                "title": n.title,
                "body": n.body,
                "relatedId": n.related_id,
                "read": n.is_read,
                "createdAt": n.created_at.isoformat(),
            }
            for n in rows
        ]
    }


@router.put("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: str,
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.get(Notification, notification_id)
    if not row or row.user_id != user.sub:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    row.is_read = True
    row.updated_at = datetime.now(timezone.utc) if hasattr(row, "updated_at") else None
    db.commit()
    return {"ok": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(user: AuthPrincipal = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.user_id == user.sub, Notification.is_read.is_(False)).update(
        {"is_read": True}
    )
    db.commit()
    return {"ok": True}
