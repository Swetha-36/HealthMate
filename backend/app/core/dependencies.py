"""FastAPI security dependencies & role-based access control."""
from enum import Enum
from typing import Iterable, Optional

import jwt
from fastapi import Depends, HTTPException, Query, WebSocket, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from app.core.security import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)


class UserRole(str, Enum):
    PATIENT = "PATIENT"
    DOCTOR = "DOCTOR"
    HOSPITAL_ADMIN = "HOSPITAL_ADMIN"
    AMBULANCE_STAFF = "AMBULANCE_STAFF"


class AuthPrincipal(BaseModel):
    sub: str
    email: str
    role: UserRole
    full_name: str
    linked_patient_id: Optional[str] = None
    linked_doctor_id: Optional[str] = None
    linked_hospital_id: Optional[str] = None
    linked_ambulance_id: Optional[str] = None


def _principal_from_token(token: str) -> AuthPrincipal:
    try:
        payload = decode_access_token(token)
        return AuthPrincipal(
            sub=str(payload["sub"]),
            email=str(payload.get("email", "")),
            role=UserRole(str(payload["role"]).upper()),
            full_name=str(payload.get("full_name", "")),
            linked_patient_id=payload.get("linked_patient_id"),
            linked_doctor_id=payload.get("linked_doctor_id"),
            linked_hospital_id=payload.get("linked_hospital_id"),
            linked_ambulance_id=payload.get("linked_ambulance_id"),
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing authentication token.",
        ) from exc


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    token_query: Optional[str] = Query(default=None, alias="token"),
) -> AuthPrincipal:
    raw_token = credentials.credentials if credentials else token_query
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    return _principal_from_token(raw_token)


def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Optional[AuthPrincipal]:
    if not credentials or not credentials.credentials:
        return None
    try:
        return _principal_from_token(credentials.credentials)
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


def authenticate_websocket(websocket: WebSocket, allowed_roles: Optional[Iterable[UserRole]] = None) -> AuthPrincipal:
    auth_header = websocket.headers.get("authorization") or ""
    token = None
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
    if not token:
        token = websocket.query_params.get("token")
    if not token:
        raise PermissionError("WebSocket authentication token is required.")
    principal = _principal_from_token(token)
    if allowed_roles is not None and principal.role not in set(allowed_roles):
        raise PermissionError("Forbidden role for WebSocket subscription.")
    return principal
