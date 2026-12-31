"""FastAPI security dependencies & role-based access control."""

from datetime import datetime, timezone
from enum import Enum
from typing import Iterable, Optional

import jwt
from fastapi import Depends, HTTPException, WebSocket, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.domain import RevokedToken, User
from app.models.ecosystem import BloodBank, Caretaker, ServiceProvider
from app.models.privacy import LoginSession
from app.services.sessions import scope

bearer_scheme = HTTPBearer(auto_error=False)


class UserRole(str, Enum):
    PATIENT = "PATIENT"
    DOCTOR = "DOCTOR"
    HOSPITAL_ADMIN = "HOSPITAL_ADMIN"
    AMBULANCE_STAFF = "AMBULANCE_STAFF"

    BLOOD_BANK_STAFF = "BLOOD_BANK_STAFF"
    CARETAKER = "CARETAKER"
    SERVICE_PROVIDER = "SERVICE_PROVIDER"
    NURSE = "NURSE"
    PHYSIOTHERAPIST = "PHYSIOTHERAPIST"
    LAB_STAFF = "LAB_STAFF"
    PHARMACY_STAFF = "PHARMACY_STAFF"
    SUPER_ADMIN = "SUPER_ADMIN"
    OPERATIONS_ADMIN = "OPERATIONS_ADMIN"
    VERIFICATION_ADMIN = "VERIFICATION_ADMIN"
    FINANCE_ADMIN = "FINANCE_ADMIN"
    SUPPORT_ADMIN = "SUPPORT_ADMIN"


ADMIN_ROLES = (
    UserRole.SUPER_ADMIN,
    UserRole.OPERATIONS_ADMIN,
    UserRole.VERIFICATION_ADMIN,
    UserRole.FINANCE_ADMIN,
    UserRole.SUPPORT_ADMIN,
)
PROVIDER_ROLES = (
    UserRole.SERVICE_PROVIDER,
    UserRole.NURSE,
    UserRole.PHYSIOTHERAPIST,
    UserRole.LAB_STAFF,
    UserRole.PHARMACY_STAFF,
)


class AuthPrincipal(BaseModel):
    sub: str
    email: str
    role: UserRole
    full_name: str
    sid: Optional[str] = None
    jti: Optional[str] = None
    exp: Optional[int] = None
    linked_patient_id: Optional[str] = None
    linked_doctor_id: Optional[str] = None
    linked_hospital_id: Optional[str] = None
    linked_blood_bank_id: Optional[str] = None
    linked_caretaker_id: Optional[str] = None
    linked_provider_id: Optional[str] = None
    linked_ambulance_id: Optional[str] = None


def _principal_from_token(token: str, db: Optional[Session] = None) -> AuthPrincipal:
    try:
        payload = decode_access_token(token)
        jti = payload.get("jti")
        if not jti or db is None:
            raise HTTPException(401, "Invalid session")
        account = db.get(User, payload["sub"])
        if not account or not account.active or account.deleted_at or account.role != payload["role"]:
            raise HTTPException(401, "Inactive or changed account")
        fields = (
            "linked_patient_id",
            "linked_doctor_id",
            "linked_hospital_id",
            "linked_ambulance_id",
            "linked_blood_bank_id",
            "linked_caretaker_id",
            "linked_provider_id",
        )
        if any(getattr(account, key) != payload.get(key) for key in fields):
            raise HTTPException(401, "Account assignment changed")
        required = dict(zip(("PATIENT", "DOCTOR", "HOSPITAL_ADMIN", "AMBULANCE_STAFF"), fields))
        required.update({r.value: "linked_provider_id" for r in PROVIDER_ROLES})
        required.update(BLOOD_BANK_STAFF="linked_blood_bank_id", CARETAKER="linked_caretaker_id")
        if account.role not in required and account.role not in ADMIN_ROLES:
            raise HTTPException(403, "Unknown role")
        if account.role in required and not payload.get(required[account.role]):
            raise HTTPException(403, "Account assignment required")
        if account.role in PROVIDER_ROLES:
            provider = db.get(ServiceProvider, account.linked_provider_id)
            if (
                not provider
                or provider.verification_status != "Verified"
                or provider.user_id not in (None, account.id)
            ):
                raise HTTPException(403, "Verified provider assignment required")
        elif account.role == UserRole.CARETAKER:
            caretaker = db.get(Caretaker, account.linked_caretaker_id)
            if (
                not caretaker
                or caretaker.verification_status != "Verified"
                or caretaker.user_id not in (None, account.id)
            ):
                raise HTTPException(403, "Verified caretaker assignment required")
        elif account.role == UserRole.BLOOD_BANK_STAFF:
            bank = db.get(BloodBank, account.linked_blood_bank_id)
            if (
                not bank
                or bank.verification_status != "Verified"
                or bank.staff_user_id not in (None, account.id)
            ):
                raise HTTPException(403, "Verified blood bank assignment required")
        if db is not None and jti:
            if db.get(RevokedToken, str(jti)) is not None:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Authentication token has been revoked.",
                )
        if account.password_changed_at is not None:
            changed_at = account.password_changed_at
            if changed_at.tzinfo is None:
                changed_at = changed_at.replace(tzinfo=timezone.utc)
            iat = payload.get("iat")
            if (
                iat is None
                or isinstance(iat, bool)
                or not isinstance(iat, (int, float))
                or iat < int(changed_at.timestamp())
            ):
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Session invalidated by password change. Please sign in again.",
                )
        sid = payload.get("sid")
        live = db.get(LoginSession, sid) if sid else None
        if sid or get_settings().environment in {"production", "staging"}:
            if (
                not live
                or live.subject != account.id
                or live.revoked
                or live.scope != scope(account)
                or live.expires.replace(tzinfo=timezone.utc) <= datetime.now(timezone.utc)
                or (
                    account.role != "PATIENT"
                    and not live.mfa
                    and get_settings().environment in {"production", "staging"}
                )
            ):
                raise HTTPException(401, "Session expired or revoked")
        return AuthPrincipal(
            sub=str(payload["sub"]),
            email=account.email,
            sid=sid,
            role=UserRole(str(payload["role"]).upper()),
            full_name=account.full_name,
            jti=str(jti) if jti else None,
            exp=int(payload["exp"]) if payload.get("exp") is not None else None,
            linked_patient_id=payload.get("linked_patient_id"),
            linked_doctor_id=payload.get("linked_doctor_id"),
            linked_hospital_id=payload.get("linked_hospital_id"),
            linked_blood_bank_id=payload.get("linked_blood_bank_id"),
            linked_caretaker_id=payload.get("linked_caretaker_id"),
            linked_provider_id=payload.get("linked_provider_id"),
            linked_ambulance_id=payload.get("linked_ambulance_id"),
        )
    except HTTPException:
        raise
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing authentication token.",
        ) from exc
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database temporarily unavailable.",
        ) from exc


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthPrincipal:
    raw_token = credentials.credentials if credentials else None
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    return _principal_from_token(raw_token, db=db)


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[AuthPrincipal]:
    if not credentials or not credentials.credentials:
        return None
    try:
        return _principal_from_token(credentials.credentials, db=db)
    except HTTPException:
        return None


def require_roles(*allowed_roles: UserRole):
    allowed_set = set(allowed_roles)

    def _checker(user: AuthPrincipal = Depends(get_current_user)) -> AuthPrincipal:
        if user.role not in allowed_set:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Forbidden for role {user.role.value}. Required: {[r.value for r in allowed_set]}",
            )
        return user

    return _checker


def authenticate_websocket(
    websocket: WebSocket,
    allowed_roles: Optional[Iterable[UserRole]] = None,
    db: Optional[Session] = None,
) -> AuthPrincipal:
    auth_header = websocket.headers.get("authorization") or ""
    token = None
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
    if not token:
        protocols = websocket.scope.get("subprotocols", [])
        if len(protocols) == 2 and protocols[0] == "healthmate":
            token = protocols[1]
    if not token:
        raise PermissionError("WebSocket authentication token is required.")
    try:
        principal = _principal_from_token(token, db=db)
    except HTTPException as exc:
        raise PermissionError(exc.detail) from exc
    if allowed_roles is not None and principal.role not in set(allowed_roles):
        raise PermissionError("Forbidden role for WebSocket subscription.")
    return principal
