"""Authentication, role management, patient profiles, and user notifications."""
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, UserRole, get_current_user, require_roles
from app.core.rate_limit import limiter
from app.core.security import hash_password, hash_reset_token, verify_password
from app.db.session import get_db
from app.models.domain import (
    EmergencyRequest,
    Medicine,
    Notification,
    PasswordResetToken,
    Patient,
    RevokedToken,
    User,
)
from app.models.privacy import LoginSession
from app.schemas.auth import (
    EmergencyConsentUpdate,
    LoginRequest,
    PasswordResetConfirmSchema,
    PasswordResetRequestSchema,
    PatientProfileUpdate,
    RegisterRequest,
)
from app.services.serializers import create_id, log_audit
from app.services.sessions import issue, rotate, verify_factor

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
        "linkedBloodBankId": user.linked_blood_bank_id,
        "linkedCaretakerId": user.linked_caretaker_id,
        "linkedProviderId": user.linked_provider_id,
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

    if payload.role != "PATIENT" or any((payload.doctorId, payload.hospitalId, payload.ambulanceId)):
        raise HTTPException(403, "Staff access requires verified provisioning")
    if len(payload.password.encode()) > 72:
        raise HTTPException(422, "Password exceeds 72 bytes")
    user_id = create_id("usr")
    linked_patient_id = create_id("pat")
    user = User(
        id=user_id,
        email=email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        full_name=payload.fullName.strip(),
        phone=payload.phone.strip(),
        linked_patient_id=linked_patient_id,
        active=True,
    )
    db.add(user)
    db.flush()

    if linked_patient_id:
        db.add(
            Patient(
                id=linked_patient_id,
                user_id=user.id,
                full_name=user.full_name,
                phone=user.phone,
                email=user.email,
                qr_consent_granted=False, qr_access_token=secrets.token_urlsafe(32),
            )
        )

    log_audit(db, "user", user.id, user.id, user.role, "USER_REGISTERED", {})
    db.commit()
    db.refresh(user)

    return {**issue(db,user), "user":_user_out(user)}


@router.post("/auth/login")
@limiter.limit(settings.rate_limit_auth)
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = (
        db.query(User)
        .filter(User.email == email, User.active.is_(True), User.deleted_at.is_(None))
        .first()
    )
    if not user or len(payload.password.encode())>72 or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    return {**issue(db,user,verify_factor(db,user,payload.otp)), "user":_user_out(user)}


@router.post("/auth/demo-login")
@limiter.limit(settings.rate_limit_auth)
def demo_patient_login(request: Request, db: Session = Depends(get_db)):
    if settings.environment != "development":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found.")
    client_host = (request.client.host if request.client else "").strip().lower()
    if client_host not in {"127.0.0.1", "::1", "localhost", "testclient"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo sign-in is only available from localhost in development mode.",
        )
    user = (
        db.query(User)
        .filter(
            User.id == "usr_patient_primary",
            User.email == "eleanor.vance@mediconnect.demo",
            User.role == "PATIENT",
            User.active.is_(True),
            User.deleted_at.is_(None),
        )
        .first()
    )
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Demo patient account is not seeded in this database.",
        )

    log_audit(db, "user", user.id, user.id, user.role, "USER_DEMO_LOGIN", {"mode": "dev_loopback"})
    db.commit()
    return {**issue(db,user), "user":_user_out(user)}


class Refresh(BaseModel):
    refreshToken:str=Field(min_length=40,max_length=160,repr=False)


@router.post("/auth/refresh")
@limiter.limit(settings.rate_limit_auth)
def refresh(request:Request,payload:Refresh,db:Session=Depends(get_db)):
    return rotate(db,payload.refreshToken)


@router.get("/auth/sessions")
def sessions(user:AuthPrincipal=Depends(get_current_user),db:Session=Depends(get_db)):
    rows=db.query(LoginSession).filter(LoginSession.subject==user.sub,LoginSession.revoked.is_(False),
        LoginSession.expires>datetime.now(timezone.utc)).all()
    return {"sessions":[{"id":r.id,"current":r.id==user.sid,"created":r.created_at,"expires":r.expires,"mfa":r.mfa} for r in rows]}


@router.delete("/auth/sessions/{sid}")
def revoke_session(sid:str,user:AuthPrincipal=Depends(get_current_user),db:Session=Depends(get_db)):
    q=db.query(LoginSession).filter_by(subject=user.sub)
    if sid!="all":
        q=q.filter_by(id=sid)
    if not q.update({LoginSession.revoked:True}):
        raise HTTPException(404,"Session unavailable")
    db.commit()
    return {"ok":True}


@router.post("/auth/logout")
def logout(user: AuthPrincipal = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.sid:
        db.query(LoginSession).filter_by(id=user.sid,subject=user.sub).update({LoginSession.revoked:True})
    if user.jti and db.get(RevokedToken, user.jti) is None:
        exp_dt = datetime.fromtimestamp(user.exp, tz=timezone.utc) if user.exp else None
        db.add(RevokedToken(jti=user.jti, user_id=user.sub, expires_at=exp_dt))
    log_audit(db, "user", user.sub, user.sub, user.role.value, "USER_LOGOUT", {})
    db.commit()
    return {"ok": True}


@router.post("/auth/password-reset/request")
@limiter.limit(settings.rate_limit_auth)
def request_password_reset(
    request: Request,
    payload: PasswordResetRequestSchema,
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    user = (
        db.query(User)
        .filter(User.email == email, User.active.is_(True), User.deleted_at.is_(None))
        .first()
    )
    if user:
        now = datetime.now(timezone.utc)
        db.query(PasswordResetToken).filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        ).update({"used_at": now})
        raw_token = secrets.token_urlsafe(24)
        db.add(
            PasswordResetToken(
                id=create_id("rst"),
                user_id=user.id,
                token_hash=hash_reset_token(raw_token),
                expires_at=now + timedelta(minutes=15),
            )
        )
        log_audit(db, "user", user.id, user.id, user.role, "PASSWORD_RESET_REQUESTED", {})
        db.commit()

    response = {
        "ok": True,
        "message": "If an active account matches that email, password reset instructions have been issued.",
    }
    return response


@router.post("/auth/password-reset/confirm")
@limiter.limit(settings.rate_limit_auth)
def confirm_password_reset(
    request: Request,
    payload: PasswordResetConfirmSchema,
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    user = (
        db.query(User)
        .filter(User.email == email, User.active.is_(True), User.deleted_at.is_(None))
        .first()
    )
    if not user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token.")

    token_row = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.token_hash == hash_reset_token(payload.resetToken.strip()),
            PasswordResetToken.used_at.is_(None),
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    if not token_row:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token.")
    exp = token_row.expires_at if token_row.expires_at.tzinfo else token_row.expires_at.replace(tzinfo=timezone.utc)
    if exp < now:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset token has expired.")

    if len(payload.newPassword.encode("utf-8")) > 72:
        raise HTTPException(422, "Password exceeds 72 bytes")

    db.query(LoginSession).filter_by(subject=user.id).update({LoginSession.revoked:True})
    user.password_hash = hash_password(payload.newPassword)
    user.password_changed_at = now
    token_row.used_at = now
    log_audit(db, "user", user.id, user.id, user.role, "PASSWORD_RESET_COMPLETED", {})
    db.commit()
    return {"ok": True}


@router.get("/auth/me")
def get_me(user: AuthPrincipal = Depends(get_current_user), db: Session = Depends(get_db)):
    db_user = db.get(User, user.sub)
    if db_user is None:
        raise HTTPException(401, "Account unavailable")
    return {"user": _user_out(db_user)}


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
    if "dateOfBirth" in updates and pat.date_of_birth!=updates["dateOfBirth"]:
        from app.models.ecosystem import BloodDonor
        from app.models.privacy import Authority, Consent
        db.query(Authority).filter_by(subject=user.sub,kind="age").update({Authority.revoked:True})
        db.query(Consent).filter_by(subject=user.sub).update({Consent.granted:False,Consent.version:Consent.version+1})
        db.query(BloodDonor).filter_by(user_id=user.sub).update({BloodDonor.allow_direct_requests:False})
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
    if payload.includeBloodGroup is not None:
        pat.qr_include_blood = payload.includeBloodGroup
    if payload.medicineIds is not None:
        selected = set(payload.medicineIds)
        valid = db.query(Medicine).filter_by(patient_id=pat_id, status="Active", deleted_at=None).filter(
            Medicine.id.in_(selected)
        ).count()
        if valid != len(selected):
            raise HTTPException(status_code=422, detail="Choose your own active medications.")
        pat.qr_medicine_ids = sorted(selected)
    if payload.rotateToken or not pat.qr_consent_granted or any(
        value is False for value in (payload.includeBloodGroup, payload.includeAllergiesAndConditions, payload.includeEmergencyContact, payload.includeInstructions)
    ):
        db.query(EmergencyRequest).filter_by(patient_id=pat_id).update(
            {"emergency_qr_token": None, "emergency_qr_expires_at": None}
        )
    if payload.rotateToken or not pat.qr_access_token or not pat.qr_consent_granted:
        pat.qr_access_token = f"MC-QR-{secrets.token_urlsafe(32)}"

    log_audit(db, "patient", pat_id, user.sub, user.role.value, "QR_CONSENT_UPDATED", {"consentGranted": pat.qr_consent_granted})
    db.commit()
    db.refresh(pat)
    return _consent(pat)


@router.get("/patients/me/emergency-consent")
def get_consent(user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)), db: Session = Depends(get_db)):
    pat = db.get(Patient, user.linked_patient_id)
    if not pat or pat.deleted_at:
        raise HTTPException(404, "Patient profile not found.")
    return _consent(pat)


def _consent(pat):
    return {
        "consentGranted": pat.qr_consent_granted,
        "includeAllergiesAndConditions": pat.qr_include_allergies,
        "includeEmergencyContact": pat.qr_include_emergency_contact,
        "includeBloodGroup": pat.qr_include_blood,
        "medicineIds": pat.qr_medicine_ids or [],
        "includeInstructions": pat.qr_include_instructions,
        "accessToken": pat.qr_access_token,
    }


@router.get("/notifications")
def list_notifications(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    base_q = db.query(Notification).filter(Notification.user_id == user.sub)
    total = base_q.count()
    rows = base_q.order_by(Notification.created_at.desc()).offset(offset).limit(limit).all()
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
        ],
        "pagination": {"limit": limit, "offset": offset, "total": total},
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
    db.commit()
    return {"ok": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(user: AuthPrincipal = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.user_id == user.sub, Notification.is_read.is_(False)).update(
        {"is_read": True}
    )
    db.commit()
    return {"ok": True}
