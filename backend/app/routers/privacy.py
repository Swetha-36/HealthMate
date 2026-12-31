"""Data Principal controls and restricted privacy operations."""

from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.core.security import decrypt_sensitive_json, encrypt_sensitive_json
from app.db.session import get_db
from app.models.domain import Patient
from app.models.ecosystem import BloodDonor
from app.models.privacy import Authority, Case, Consent, Event, Incident, utcnow
from app.services.privacy import PURPOSES, adult, adult_verified, notice_id, recipient, record

router = APIRouter(prefix="/privacy", tags=["Privacy"])
DB = Annotated[Session, Depends(get_db)]
Owner = Annotated[AuthPrincipal, Depends(require_roles(UserRole.PATIENT))]


def privacy_officer(
    user: AuthPrincipal = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.VERIFICATION_ADMIN)),
) -> AuthPrincipal:
    if user.sub not in {x.strip() for x in get_settings().privacy_officers.split(",")}:
        raise HTTPException(403, "Designated privacy officer required")
    return user


Officer = Annotated[AuthPrincipal, Depends(privacy_officer)]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Choice(Body):
    granted: bool = Field(strict=True)
    version: int = Field(ge=0)
    notice: str = Field(min_length=64, max_length=64)
    language: Literal["en"] = "en"


class Request(Body):
    kind: Literal[
        "age",
        "access",
        "correction",
        "erasure",
        "grievance",
        "nomination",
        "revoke_nomination",
        "guardian",
        "export",
        "withdrawal",
    ]
    details: str = Field(min_length=3, max_length=1500)


class Decision(Body):
    status: Literal["IN_REVIEW", "FULFILLED", "DENIED"]
    response: str = Field(min_length=5, max_length=1500)
    evidenceId: UUID


def iso(dt: datetime) -> str:
    return dt.replace(tzinfo=timezone.utc).isoformat()


def commit(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Record changed. Refresh before retrying.") from None


@router.get("/notice")
def notice():
    return {
        "version": "2026.1",
        "contact": get_settings().privacy_contact,
        "description": "HealthMate uses identity, health, contact and booking details to provide requested care. Assigned care teams receive relevant details. Emergency responders may receive location and necessary medical information during an emergency.",
        "rights": "Use Privacy to request access, correction, erasure, nomination or a grievance. Withdraw optional choices at any time. Legal retention may apply. You may approach the Data Protection Board after exhausting the grievance process.",
        "grievanceDays": 90,
        "choices": [
            {"purpose": k, "label": v[0], "data": v[1], "recipient": recipient(k), "notice": notice_id(k)}
            for k, v in PURPOSES.items()
        ],
    }


@router.get("/consents")
def consents(user: Owner, db: DB):
    rows = {r.purpose: r for r in db.query(Consent).filter_by(subject=user.sub)}
    result = notice()
    for entry in result["choices"]:
        row = rows.get(entry["purpose"])
        entry.update(
            version=row.version if row else 0,
            granted=bool(row and row.granted),
            needsRenewal=bool(row and row.granted and row.notice != entry["notice"]),
        )
    return result


@router.put("/consents/{purpose}")
def set_choice(purpose: str, payload: Choice, user: Owner, db: DB):
    if purpose not in PURPOSES:
        raise HTTPException(404, "Unknown purpose")
    if payload.granted and (not recipient(purpose) or payload.notice != notice_id(purpose)):
        raise HTTPException(409, "Review current notice and provider")
    if payload.granted and (
        not user.linked_patient_id
        or not adult_verified(db, user.sub, db.get(Patient, user.linked_patient_id))
    ):
        raise HTTPException(403, "Optional processing requires an adult profile")
    q = db.query(Consent).filter_by(subject=user.sub, purpose=purpose)
    values: dict = dict(
        granted=payload.granted,
        version=payload.version + 1,
        notice=notice_id(purpose),
        language=payload.language,
        updated_at=utcnow(),
    )
    if not payload.version:
        db.add(Consent(subject=user.sub, purpose=purpose, **values))
    elif not q.filter_by(version=payload.version).update(values, synchronize_session=False):
        raise HTTPException(409, "Refresh before changing this choice")
    if purpose == "donor_directory" and not payload.granted:
        db.query(BloodDonor).filter_by(user_id=user.sub).update({BloodDonor.allow_direct_requests: False})
    record(
        db,
        user.sub,
        user.sub,
        "GRANTED" if payload.granted else "WITHDRAWN",
        purpose,
        recipient(purpose),
        {
            "notice": notice_id(purpose),
            "wording": list(PURPOSES[purpose]),
            "language": payload.language,
            "version": payload.version + 1,
        },
    )
    commit(db)
    return {"version": payload.version + 1, "granted": payload.granted}


@router.get("/access-history")
def history(user: Owner, db: DB, offset: int = Query(0, ge=0)):
    rows = (
        db.query(Event)
        .filter_by(subject=user.sub)
        .order_by(Event.created_at.desc(), Event.id)
        .offset(offset)
        .limit(100)
    )
    return {
        "events": [
            {"time": iso(r.created_at), "action": r.action, "purpose": r.purpose, "recipient": r.recipient}
            for r in rows
        ]
    }


def summary(row: Case) -> dict:
    return {
        "id": row.id,
        "kind": row.kind,
        "status": row.status,
        "due": iso(row.due),
        "created": iso(row.created_at),
        "response": (decrypt_sensitive_json(row.response) or {}).get("message"),
    }


@router.post("/requests", status_code=201)
def request_right(payload: Request, user: Owner, db: DB):
    case = Case(
        subject=user.sub,
        kind=payload.kind,
        details=encrypt_sensitive_json({"message": payload.details}),
        due=utcnow() + timedelta(days=90 if payload.kind == "grievance" else 30),
    )
    db.add(case)
    db.flush()
    record(db, user.sub, user.sub, "REQUESTED", payload.kind, evidence={"case": case.id})
    commit(db)
    return summary(case)


@router.get("/requests")
def requests(user: Owner, db: DB, offset: int = Query(0, ge=0)):
    rows = (
        db.query(Case).filter_by(subject=user.sub).order_by(Case.created_at.desc()).offset(offset).limit(100)
    )
    active = db.query(Authority).filter(
        Authority.subject == user.sub, Authority.revoked.is_(False), Authority.valid_until > utcnow()
    )
    return {
        "requests": [summary(c) for c in rows],
        "verifications": [{"id": g.case_id, "kind": g.kind, "expires": iso(g.valid_until)} for g in active],
    }


@router.get("/operations/requests")
def queue(officer: Officer, db: DB, offset: int = Query(0, ge=0)):
    rows = db.query(Case).filter(Case.closed.is_(None)).order_by(Case.due).offset(offset).limit(100)
    return {"requests": [summary(c) for c in rows]}


@router.get("/operations/requests/{case_id}")
def review(case_id: str, officer: Officer, db: DB):
    case = db.get(Case, case_id)
    if not case:
        raise HTTPException(404, "Request unavailable")
    record(db, case.subject, officer.sub, "REVIEWED", case.kind, "Privacy office", {"case": case.id})
    db.commit()
    return {
        **summary(case),
        "subject": case.subject,
        "details": decrypt_sensitive_json(case.details),
        "hold": case.hold,
    }


@router.patch("/operations/requests/{case_id}")
def decide(case_id: str, payload: Decision, officer: Officer, db: DB):
    case = db.get(Case, case_id, with_for_update=True)
    if not case or case.closed:
        raise HTTPException(409, "Request unavailable or closed")
    if case.status == "OPEN" and payload.status != "IN_REVIEW":
        raise HTTPException(409, "Review required")
    if payload.status == "FULFILLED" and case.kind in {"age", "guardian"}:
        raise HTTPException(409, "Use evidence verification")
    if (
        payload.status == "FULFILLED"
        and case.kind == "erasure"
        and db.query(Case.id).filter_by(subject=case.subject, hold=True).first()
    ):
        raise HTTPException(409, "Legal hold is active")
    case.status = payload.status
    case.response = encrypt_sensitive_json({"message": payload.response})
    if payload.status != "IN_REVIEW":
        case.closed = utcnow()
    record(
        db,
        case.subject,
        officer.sub,
        payload.status,
        case.kind,
        "Privacy office",
        {"reference": str(payload.evidenceId), "case": case.id},
    )
    db.commit()
    return summary(case)


class Hold(Body):
    active: bool
    reference: UUID


@router.put("/operations/requests/{case_id}/hold")
def legal_hold(case_id: str, payload: Hold, officer: Officer, db: DB):
    case = db.get(Case, case_id, with_for_update=True)
    if not case:
        raise HTTPException(404, "Request unavailable")
    case.hold = payload.active
    record(
        db,
        case.subject,
        officer.sub,
        "HOLD" if payload.active else "RELEASE",
        case.kind,
        evidence={"case": case.id, "reference": str(payload.reference)},
    )
    db.commit()
    return {"hold": case.hold}


class Report(Body):
    reference: UUID
    discovered: AwareDatetime
    certRequired: bool


def incident_summary(row: Incident) -> dict:
    start = row.discovered.replace(tzinfo=timezone.utc)
    deadlines = {"board_initial": start, "individuals": start, "detailed": start + timedelta(hours=72)}
    if row.cert_required:
        deadlines["cert"] = start + timedelta(hours=6)
    return {
        "id": row.id,
        "reference": row.reference,
        "notifications": {
            k: {
                "deadline": iso(deadline),
                "recorded": iso(getattr(row, k)) if getattr(row, k) else None,
                "outstanding": not getattr(row, k),
                "dueNow": not getattr(row, k) and utcnow() >= deadline,
            }
            for k, deadline in deadlines.items()
        },
    }


@router.post("/operations/incidents", status_code=201)
def report(payload: Report, officer: Officer, db: DB):
    start = payload.discovered.astimezone(timezone.utc)
    if start > utcnow():
        raise HTTPException(422, "Discovery cannot be in the future")
    row = Incident(reference=str(payload.reference), discovered=start, cert_required=payload.certRequired)
    db.add(row)
    record(db, officer.sub, officer.sub, "OPENED", "incident", evidence={"reference": row.reference})
    commit(db)
    return incident_summary(row)


@router.get("/operations/incidents")
def deadlines(officer: Officer, db: DB, offset: int = Query(0, ge=0)):
    return {
        "incidents": [
            incident_summary(r)
            for r in db.query(Incident).order_by(Incident.discovered.desc()).offset(offset).limit(100)
        ]
    }


class Receipt(Body):
    evidenceId: UUID
    notification: Literal["board_initial", "individuals", "detailed", "cert"]


@router.post("/operations/incidents/{incident_id}/receipts")
def attest(incident_id: str, payload: Receipt, officer: Officer, db: DB):
    row = db.get(Incident, incident_id, with_for_update=True)
    if (
        not row
        or payload.notification not in incident_summary(row)["notifications"]
        or getattr(row, payload.notification)
    ):
        raise HTTPException(409, "Invalid notification receipt")
    setattr(row, payload.notification, utcnow())
    record(
        db,
        officer.sub,
        officer.sub,
        "RECEIPT",
        payload.notification,
        evidence={"id": row.id, "reference": str(payload.evidenceId)},
    )
    db.commit()
    return incident_summary(row)


class Verification(Body):
    evidenceId: UUID
    validUntil: AwareDatetime
    birth: date
    name: str = Field(min_length=1, max_length=150)


@router.post("/operations/requests/{case_id}/verify", status_code=201)
def verify(case_id: str, payload: Verification, officer: Officer, db: DB):
    row = db.get(Case, case_id, with_for_update=True)
    if (
        not row
        or row.status != "IN_REVIEW"
        or row.kind not in {"age", "guardian"}
        or row.subject == officer.sub
    ):
        raise HTTPException(409, "Independent evidence review required")
    end = payload.validUntil.astimezone(timezone.utc)
    if not utcnow() < end <= utcnow() + timedelta(days=365):
        raise HTTPException(422, "Verification must expire within one year")
    if payload.birth > utcnow().date():
        raise HTTPException(422, "Invalid birth date")
    if row.kind == "guardian":
        from app.services.privacy import guardian_matches

        birth = payload.birth.isoformat()
        if not guardian_matches([{"birth": birth, "name": payload.name}], payload.name, birth):
            raise HTTPException(422, "Child verification requires a minor")
    if row.kind == "age":
        pat = db.query(Patient).filter_by(user_id=row.subject).first()
        if not pat or pat.date_of_birth != payload.birth.isoformat() or not adult(pat):
            raise HTTPException(409, "Age verification does not match profile")
    db.add(
        Authority(
            case_id=row.id,
            subject=row.subject,
            kind=row.kind,
            valid_until=end,
            evidence=encrypt_sensitive_json(
                {
                    "name": payload.name,
                    "birth": payload.birth.isoformat(),
                    "reference": str(payload.evidenceId),
                }
            ),
        )
    )
    row.status = "FULFILLED"
    row.closed = utcnow()
    row.response = encrypt_sensitive_json(
        {"message": "Verification recorded until " + end.date().isoformat()}
    )
    record(db, row.subject, officer.sub, "VERIFIED", row.kind, "Privacy office", {"case": row.id})
    commit(db)
    return summary(row)


@router.delete("/authorities/{case_id}")
def withdraw_authority(case_id: str, user: Owner, db: DB):
    grant = db.query(Authority).filter_by(case_id=case_id, subject=user.sub).with_for_update().first()
    if not grant:
        raise HTTPException(404, "Verification not found")
    if grant.revoked:
        return {"ok": True}
    grant.revoked = True
    if grant.kind == "age":
        db.query(Consent).filter_by(subject=user.sub).update(
            {Consent.granted: False, Consent.version: Consent.version + 1}
        )
        db.query(BloodDonor).filter_by(user_id=user.sub).update({BloodDonor.allow_direct_requests: False})
    record(db, user.sub, user.sub, "REVOKED", grant.kind, evidence={"case": case_id})
    db.commit()
    return {"ok": True}
