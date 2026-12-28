"""FastAPI router for Pregnancy Care & Maternity Journey (strict female-only gate)."""
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.db.session import get_db
from app.models.domain import Patient
from app.models.pregnancy import (
    PregnancyKickSession,
    PregnancyProfile,
    PregnancySupplementLog,
    PregnancySymptomLog,
    PregnancyVisitLog,
)
from app.schemas.pregnancy import (
    PregnancyKickSessionCreateRequest,
    PregnancyProfileUpsertRequest,
    PregnancySupplementToggleRequest,
    PregnancySymptomCreateRequest,
    PregnancyVisitToggleRequest,
    PregnancyWeekPatchRequest,
)
from app.services.pregnancy_service import (
    CLINICAL_DISCLAIMER,
    compute_live_week,
    evaluate_symptoms,
    get_trimester_info,
    get_week_guidance,
    is_female_gender,
    sync_pregnancy_dates,
)
from app.services.serializers import create_id, log_audit

router = APIRouter(prefix="/pregnancy", tags=["Pregnancy Care & Maternity"])

FEMALE_GATE_MESSAGE = "Pregnancy care mode is only available for female profiles."


class FemaleProfileRequiredError(Exception):
    """Raised when a non-female patient calls any /api/v1/pregnancy/* endpoint."""

    def __init__(self, message: str = FEMALE_GATE_MESSAGE):
        super().__init__(message)
        self.message = message


def require_female_patient(
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> tuple[AuthPrincipal, Patient]:
    if not user.linked_patient_id:
        raise HTTPException(status_code=403, detail="Patient profile not linked to account.")
    patient = db.get(Patient, user.linked_patient_id)
    if not patient or patient.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    if not is_female_gender(patient.gender):
        raise FemaleProfileRequiredError(FEMALE_GATE_MESSAGE)
    return user, patient


def _profile_out(row: Optional[PregnancyProfile], patient_id: str) -> dict:
    if row is None:
        return {
            "id": None,
            "patientId": patient_id,
            "isActive": False,
            "gestationalWeeksAtStart": 12,
            "currentWeek": 12,
            "trimester": 1,
            "trimesterLabel": "Trimester 1",
            "trimesterRange": "Weeks 1–13",
            "daysRemaining": 196,
            "pregnancyStartedAt": None,
            "lmpDate": None,
            "eddDate": None,
            "rhStatus": "Not sure",
            "isHighRisk": False,
            "updatedAt": None,
            "disclaimer": CLINICAL_DISCLAIMER,
        }
    live_week, days_remaining = compute_live_week(
        row.gestational_weeks_at_start,
        row.pregnancy_started_at,
        row.edd_date,
    )
    tri = get_trimester_info(live_week)
    return {
        "id": row.id,
        "patientId": row.patient_id,
        "isActive": bool(row.is_active),
        "gestationalWeeksAtStart": row.gestational_weeks_at_start,
        "currentWeek": live_week,
        "trimester": tri["number"],
        "trimesterLabel": tri["label"],
        "trimesterRange": tri["range"],
        "daysRemaining": days_remaining,
        "pregnancyStartedAt": row.pregnancy_started_at.isoformat() if row.pregnancy_started_at else None,
        "lmpDate": row.lmp_date,
        "eddDate": row.edd_date,
        "rhStatus": row.rh_status,
        "isHighRisk": bool(row.is_high_risk),
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
        "disclaimer": CLINICAL_DISCLAIMER,
    }


@router.get("/profile")
def get_pregnancy_profile(
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    row = db.query(PregnancyProfile).filter(PregnancyProfile.patient_id == patient.id).first()
    return _profile_out(row, patient.id)


@router.post("/profile")
def upsert_pregnancy_profile(
    payload: PregnancyProfileUpsertRequest,
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    user, patient = ctx
    row = db.query(PregnancyProfile).filter(PregnancyProfile.patient_id == patient.id).first()
    now = datetime.now(timezone.utc)

    synced = sync_pregnancy_dates(
        current_week=payload.currentWeek,
        lmp_date=payload.lmpDate,
        edd_date=payload.eddDate,
    )
    if row is None:
        row = PregnancyProfile(
            id=create_id("preg"),
            patient_id=patient.id,
            user_id=user.sub,
            is_active=payload.isActive,
            gestational_weeks_at_start=synced["currentWeek"],
            pregnancy_started_at=now,
            lmp_date=synced["lmpDate"],
            edd_date=synced["eddDate"],
            rh_status=payload.rhStatus,
            is_high_risk=payload.isHighRisk,
        )
        db.add(row)
    else:
        row.is_active = payload.isActive
        if payload.currentWeek is not None or payload.lmpDate or payload.eddDate:
            row.gestational_weeks_at_start = synced["currentWeek"]
            row.pregnancy_started_at = now
            row.lmp_date = synced["lmpDate"]
            row.edd_date = synced["eddDate"]
        row.rh_status = payload.rhStatus
        row.is_high_risk = payload.isHighRisk
        row.updated_at = now

    log_audit(
        db,
        "pregnancy_profile",
        row.id,
        user.sub,
        user.role.value,
        "PREGNANCY_PROFILE_UPDATED",
        {"isActive": row.is_active, "week": row.gestational_weeks_at_start},
    )
    db.commit()
    db.refresh(row)
    return _profile_out(row, patient.id)


@router.patch("/week")
def patch_pregnancy_week(
    payload: PregnancyWeekPatchRequest,
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    user, patient = ctx
    row = db.query(PregnancyProfile).filter(PregnancyProfile.patient_id == patient.id).first()
    now = datetime.now(timezone.utc)
    synced = sync_pregnancy_dates(current_week=payload.currentWeek)
    if row is None:
        row = PregnancyProfile(
            id=create_id("preg"),
            patient_id=patient.id,
            user_id=user.sub,
            is_active=True,
            gestational_weeks_at_start=synced["currentWeek"],
            pregnancy_started_at=now,
            lmp_date=synced["lmpDate"],
            edd_date=synced["eddDate"],
            rh_status="Not sure",
            is_high_risk=False,
        )
        db.add(row)
    else:
        row.gestational_weeks_at_start = synced["currentWeek"]
        row.pregnancy_started_at = now
        row.lmp_date = synced["lmpDate"]
        row.edd_date = synced["eddDate"]
        row.updated_at = now

    db.commit()
    db.refresh(row)
    return _profile_out(row, patient.id)


@router.get("/guidance")
def get_pregnancy_guidance(
    week: Optional[int] = Query(default=None, ge=1, le=42),
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    row = db.query(PregnancyProfile).filter(PregnancyProfile.patient_id == patient.id).first()
    effective_week = week
    rh_status = row.rh_status if row else "Not sure"
    is_high_risk = bool(row.is_high_risk) if row else False
    if effective_week is None:
        if row:
            effective_week, _ = compute_live_week(row.gestational_weeks_at_start, row.pregnancy_started_at, row.edd_date)
        else:
            effective_week = 12
    return get_week_guidance(effective_week, rh_status=rh_status, is_high_risk=is_high_risk)


@router.get("/visits")
def list_pregnancy_visits(
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    rows = db.query(PregnancyVisitLog).filter(PregnancyVisitLog.patient_id == patient.id).all()
    return {
        "visits": [
            {
                "id": r.id,
                "visitCode": r.visit_code,
                "completed": bool(r.completed),
                "visitDate": r.visit_date or "",
                "notes": r.notes or "",
                "updatedAt": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in rows
        ]
    }


@router.post("/visits/toggle")
def toggle_pregnancy_visit(
    payload: PregnancyVisitToggleRequest,
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    now = datetime.now(timezone.utc)
    row = (
        db.query(PregnancyVisitLog)
        .filter(
            PregnancyVisitLog.patient_id == patient.id,
            PregnancyVisitLog.visit_code == payload.visitCode,
        )
        .first()
    )
    if row is None:
        row = PregnancyVisitLog(
            id=create_id("pvis"),
            patient_id=patient.id,
            visit_code=payload.visitCode,
            completed=payload.completed,
            visit_date=payload.visitDate or "",
            notes=payload.notes or "",
            updated_at=now,
        )
        db.add(row)
    else:
        row.completed = payload.completed
        row.visit_date = payload.visitDate if payload.visitDate is not None else row.visit_date
        row.notes = payload.notes if payload.notes is not None else row.notes
        row.updated_at = now
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "visitCode": row.visit_code,
        "completed": bool(row.completed),
        "visitDate": row.visit_date or "",
        "notes": row.notes or "",
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


@router.get("/supplements")
def list_pregnancy_supplements(
    date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    target_date = date or datetime.now(timezone.utc).date().isoformat()
    rows = (
        db.query(PregnancySupplementLog)
        .filter(
            PregnancySupplementLog.patient_id == patient.id,
            PregnancySupplementLog.log_date == target_date,
        )
        .all()
    )
    return {
        "date": target_date,
        "supplements": [
            {
                "id": r.id,
                "date": r.log_date,
                "supplementCode": r.supplement_code,
                "taken": bool(r.taken),
                "updatedAt": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in rows
        ],
    }


@router.post("/supplements/toggle")
def toggle_pregnancy_supplement(
    payload: PregnancySupplementToggleRequest,
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    now = datetime.now(timezone.utc)
    row = (
        db.query(PregnancySupplementLog)
        .filter(
            PregnancySupplementLog.patient_id == patient.id,
            PregnancySupplementLog.log_date == payload.date,
            PregnancySupplementLog.supplement_code == payload.supplementCode,
        )
        .first()
    )
    if row is None:
        row = PregnancySupplementLog(
            id=create_id("psup"),
            patient_id=patient.id,
            log_date=payload.date,
            supplement_code=payload.supplementCode,
            taken=payload.taken,
            updated_at=now,
        )
        db.add(row)
    else:
        row.taken = payload.taken
        row.updated_at = now
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "date": row.log_date,
        "supplementCode": row.supplement_code,
        "taken": bool(row.taken),
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


@router.get("/symptoms")
def list_pregnancy_symptoms(
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    rows = (
        db.query(PregnancySymptomLog)
        .filter(PregnancySymptomLog.patient_id == patient.id)
        .order_by(PregnancySymptomLog.logged_at.desc())
        .limit(50)
        .all()
    )
    return {
        "symptoms": [
            {
                "id": r.id,
                "gestationalWeek": r.gestational_week,
                "symptoms": r.symptoms_json or [],
                "severity": r.severity,
                "triageLevel": r.triage_level,
                "triageSummary": r.triage_summary,
                "notes": r.notes or "",
                "loggedAt": r.logged_at.isoformat() if r.logged_at else None,
            }
            for r in rows
        ]
    }


@router.post("/symptoms")
def create_pregnancy_symptom_log(
    payload: PregnancySymptomCreateRequest,
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    profile = db.query(PregnancyProfile).filter(PregnancyProfile.patient_id == patient.id).first()
    if payload.gestationalWeek is not None:
        week = payload.gestationalWeek
    elif profile:
        week, _ = compute_live_week(profile.gestational_weeks_at_start, profile.pregnancy_started_at, profile.edd_date)
    else:
        week = 12

    triage = evaluate_symptoms(payload.symptoms, severity=payload.severity, gestational_week=week)
    row = PregnancySymptomLog(
        id=create_id("psym"),
        patient_id=patient.id,
        gestational_week=week,
        symptoms_json=payload.symptoms,
        severity=payload.severity,
        triage_level=triage["triageLevel"],
        triage_summary=triage["summary"],
        notes=payload.notes or "",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "gestationalWeek": row.gestational_week,
        "symptoms": row.symptoms_json or [],
        "severity": row.severity,
        "triageLevel": row.triage_level,
        "triageTitle": triage["title"],
        "triageSummary": row.triage_summary,
        "actionLabel": triage["actionLabel"],
        "matchedFlags": triage["matchedFlags"],
        "disclaimer": CLINICAL_DISCLAIMER,
        "notes": row.notes or "",
        "loggedAt": row.logged_at.isoformat() if row.logged_at else None,
    }


@router.get("/kicks")
def list_pregnancy_kicks(
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    rows = (
        db.query(PregnancyKickSession)
        .filter(PregnancyKickSession.patient_id == patient.id)
        .order_by(PregnancyKickSession.completed_at.desc())
        .limit(30)
        .all()
    )
    return {
        "sessions": [
            {
                "id": r.id,
                "gestationalWeek": r.gestational_week,
                "kickCount": r.kick_count,
                "durationSeconds": r.duration_seconds,
                "reducedMovementFlag": bool(r.reduced_movement_flag),
                "startedAt": r.started_at.isoformat() if r.started_at else None,
                "completedAt": r.completed_at.isoformat() if r.completed_at else None,
            }
            for r in rows
        ]
    }


@router.post("/kicks")
def create_pregnancy_kick_session(
    payload: PregnancyKickSessionCreateRequest,
    ctx: tuple[AuthPrincipal, Patient] = Depends(require_female_patient),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    profile = db.query(PregnancyProfile).filter(PregnancyProfile.patient_id == patient.id).first()
    if payload.gestationalWeek is not None:
        week = payload.gestationalWeek
    elif profile:
        week, _ = compute_live_week(profile.gestational_weeks_at_start, profile.pregnancy_started_at, profile.edd_date)
    else:
        week = 28

    now = datetime.now(timezone.utc)
    reduced = (
        bool(payload.reducedMovementFlag)
        if payload.reducedMovementFlag is not None
        else (payload.kickCount < 10 and payload.durationSeconds >= 7200)
    )
    started_at = now
    completed_at = now
    if payload.startedAt:
        try:
            started_at = datetime.fromisoformat(payload.startedAt.replace("Z", "+00:00"))
        except ValueError:
            started_at = now
    if payload.completedAt:
        try:
            completed_at = datetime.fromisoformat(payload.completedAt.replace("Z", "+00:00"))
        except ValueError:
            completed_at = now

    row = PregnancyKickSession(
        id=create_id("pkck"),
        patient_id=patient.id,
        gestational_week=week,
        kick_count=payload.kickCount,
        duration_seconds=payload.durationSeconds,
        reduced_movement_flag=reduced,
        started_at=started_at,
        completed_at=completed_at,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "gestationalWeek": row.gestational_week,
        "kickCount": row.kick_count,
        "durationSeconds": row.duration_seconds,
        "reducedMovementFlag": bool(row.reduced_movement_flag),
        "startedAt": row.started_at.isoformat() if row.started_at else None,
        "completedAt": row.completed_at.isoformat() if row.completed_at else None,
    }
