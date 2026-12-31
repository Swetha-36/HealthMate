"""Purpose/processor-specific authorization. Sensitive optional processing fails closed."""

from datetime import date, datetime, timezone
from hashlib import sha256

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import encrypt_sensitive_json
from app.models.domain import Patient
from app.models.privacy import Consent, Event

PURPOSES = {
    "ai_chat": ("Medmini online answers", "Question and preferred language", "gemini"),
    "voice": ("Online speech", "Text to read and preferred language", "voice"),
    "donor_directory": ("Show my donor listing to signed-in patients", "Blood group and city", "HealthMate"),
}


def recipient(purpose: str) -> str:
    settings = get_settings()
    vendor = PURPOSES[purpose][2]
    if vendor == "voice":
        vendor = settings.medmini_tts_provider.strip().lower()
        if vendor not in {"sarvam", "fish", "edge"}:
            return ""
    if vendor != "HealthMate" and vendor not in {x.strip() for x in settings.approved_processors.split(",")}:
        return ""
    return vendor


def notice_id(purpose: str) -> str:
    return sha256(repr(("2026.1", purpose, PURPOSES[purpose], recipient(purpose))).encode()).hexdigest()


def adult(patient: Patient | None) -> bool:
    if not patient or patient.deleted_at:
        return False
    try:
        dob = date.fromisoformat(patient.date_of_birth or "")
    except ValueError:
        return False
    today = datetime.now(timezone.utc).date()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day)) >= 18


def allowed(db: Session, subject: str, patient_id: str | None, purpose: str) -> bool:
    if (
        not patient_id
        or not recipient(purpose)
        or not adult_verified(db, subject, db.get(Patient, patient_id))
    ):
        return False
    return (
        db.query(Consent.id)
        .filter_by(subject=subject, purpose=purpose, granted=True, notice=notice_id(purpose))
        .first()
        is not None
    )


def record(
    db: Session,
    subject: str,
    actor: str,
    action: str,
    purpose: str,
    who: str | None = None,
    evidence: dict | None = None,
) -> None:
    db.add(
        Event(
            subject=subject,
            actor=actor,
            action=action,
            purpose=purpose,
            recipient=who,
            evidence=encrypt_sensitive_json(evidence) if evidence else None,
        )
    )


def live_authorities(db: Session, subject: str, kind: str) -> list[dict]:
    from app.core.security import decrypt_sensitive_json
    from app.models.privacy import Authority, utcnow

    rows = db.query(Authority.evidence).filter(
        Authority.subject == subject,
        Authority.kind == kind,
        Authority.valid_until > utcnow(),
        Authority.revoked.is_(False),
    )
    return [data for (encrypted,) in rows if (data := decrypt_sensitive_json(encrypted))]


def restricted() -> bool:
    return get_settings().environment in {"production", "staging"}


def adult_verified(db: Session, subject: str, patient: Patient | None) -> bool:
    if not patient or not adult(patient):
        return False
    return not restricted() or any(
        v.get("birth") == patient.date_of_birth for v in live_authorities(db, subject, "age")
    )


def guardian_matches(proofs: list[dict], name: str, birth: str) -> bool:
    try:
        dob = date.fromisoformat(birth)
    except ValueError:
        return False
    today = datetime.now(timezone.utc).date()
    if dob > today or today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day)) >= 18:
        return False
    return any(
        v.get("birth") == birth and v.get("name", "").strip().casefold() == name.strip().casefold()
        for v in proofs
    )


def require_guardian(db: Session, subject: str, name: str, birth: str) -> None:
    from fastapi import HTTPException

    if restricted() and not guardian_matches(live_authorities(db, subject, "guardian"), name, birth):
        raise HTTPException(403, "Verified guardian permission required for this child")
