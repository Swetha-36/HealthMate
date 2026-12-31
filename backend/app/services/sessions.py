"""Short lived bearer sessions. No plaintext refresh credentials at rest."""

import hashlib
import json
import secrets
import time
from datetime import datetime, timedelta, timezone

from cryptography.hazmat.primitives.hashes import SHA1
from cryptography.hazmat.primitives.twofactor.totp import TOTP
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import create_access_token, decrypt_sensitive_json
from app.models.domain import User
from app.models.privacy import LoginSession, StaffFactor

LINKS = (
    "linked_patient_id",
    "linked_hospital_id",
    "linked_ambulance_id",
    "linked_doctor_id",
    "linked_provider_id",
    "linked_caretaker_id",
    "linked_blood_bank_id",
)


def scope(user: User) -> str:
    values = [
        user.role,
        str(user.password_changed_at),
        user.password_hash,
        *[getattr(user, k) for k in LINKS],
    ]
    return hashlib.sha256(json.dumps(values).encode()).hexdigest()


def verify_factor(db: Session, user: User, code: str | None) -> bool:
    factor = db.query(StaffFactor).filter_by(subject=user.id).first()
    if not factor:
        if user.role != "PATIENT" and get_settings().environment in {"production", "staging"}:
            raise HTTPException(403, "Staff authenticator enrollment required")
        return False
    key = (decrypt_sensitive_json(factor.encrypted) or {}).get("key")
    if not code or not key:
        raise HTTPException(401, "Authenticator code required")
    now = int(time.time())
    verifier = TOTP(bytes.fromhex(key), 6, SHA1(), 30)
    if not secrets.compare_digest(verifier.generate(now), code.encode()):
        raise HTTPException(401, "Invalid authenticator code")
    if (
        not db.query(StaffFactor)
        .filter(StaffFactor.id == factor.id, StaffFactor.last_counter < now // 30)
        .update({StaffFactor.last_counter: now // 30}, synchronize_session=False)
    ):
        raise HTTPException(401, "Use a fresh authenticator code")
    return True


def issue(db: Session, user: User, mfa: bool = False, session: LoginSession | None = None) -> dict:
    now = datetime.now(timezone.utc)
    if not session:
        session = LoginSession(
            subject=user.id,
            scope=scope(user),
            mfa=mfa,
            expires=now + timedelta(hours=12 if user.role != "PATIENT" else 24),
        )
        db.add(session)
    raw = secrets.token_urlsafe(40)
    if not session.id:
        from uuid import uuid4

        session.id = str(uuid4())
    session.token_hash = hashlib.sha256((session.id + "." + raw).encode()).hexdigest()
    db.flush()
    token = create_access_token(
        {"sub": user.id, "role": user.role, "sid": session.id, **{k: getattr(user, k) for k in LINKS}}
    )
    db.commit()
    return {
        "token": token,
        "refreshToken": session.id + "." + raw,
        "sessionId": session.id,
        "expiresIn": get_settings().jwt_expire_minutes * 60,
    }


def rotate(db: Session, value: str) -> dict:
    sid, _, raw = value.partition(".")
    session = db.get(LoginSession, sid, with_for_update=True)
    now = datetime.now(timezone.utc)
    denied = HTTPException(401, "Invalid session")
    if not session or session.revoked or session.expires.replace(tzinfo=timezone.utc) <= now:
        raise denied
    old = hashlib.sha256(value.encode()).hexdigest()
    if not secrets.compare_digest(old, session.token_hash):
        # Only revoke for a previously valid credential. A guessed value must
        # never let a stranger terminate a session.
        from app.models.domain import RevokedToken

        previous = db.get(RevokedToken, old)
        if (
            previous
            and previous.user_id == session.subject
            and previous.jti == hashlib.sha256((sid + "." + raw).encode()).hexdigest()
        ):
            session.revoked = True
            db.commit()
        raise denied
    user = db.get(User, session.subject)
    if (
        not user
        or not user.active
        or user.deleted_at
        or session.scope != scope(user)
        or (
            user.role != "PATIENT"
            and get_settings().environment in {"production", "staging"}
            and not session.mfa
        )
    ):
        raise denied
    from app.models.domain import RevokedToken

    db.add(RevokedToken(jti=old, user_id=user.id, expires_at=session.expires))
    return issue(db, user, session.mfa, session)
