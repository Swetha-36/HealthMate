"""FastAPI router for Vitals & Biomarker Trend Hub (PATIENT role, ownership-verified)."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.db.session import get_db
from app.models.domain import Patient
from app.models.pregnancy import PregnancyProfile
from app.models.vitals import VitalReading
from app.schemas.vitals import MetricType, VitalCreateRequest
from app.services.pregnancy_service import is_female_gender
from app.services.serializers import create_id, log_audit
from app.services.vitals_service import (
    CLINICAL_DISCLAIMER,
    METRIC_UNITS,
    classify_vital,
    compute_vitals_summary,
    cutoff_for_days,
    parse_recorded_at,
    validate_vital_bounds,
    vital_to_dict,
)

router = APIRouter(prefix="/vitals", tags=["Vitals & Biomarkers"])


def _patient_is_actively_pregnant(db: Session, patient: Optional[Patient]) -> bool:
    if not patient or not is_female_gender(patient.gender):
        return False
    row = (
        db.query(PregnancyProfile)
        .filter(PregnancyProfile.patient_id == patient.id, PregnancyProfile.is_active.is_(True))
        .first()
    )
    return row is not None


@router.get("")
def list_vitals(
    metricType: Optional[MetricType] = Query(default=None),
    days: Optional[int] = Query(default=30, ge=1, le=365),
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    if not user.linked_patient_id:
        raise HTTPException(status_code=403, detail="Patient profile not linked to account.")
    patient = db.get(Patient, user.linked_patient_id)
    is_pregnant = _patient_is_actively_pregnant(db, patient)

    base_q = db.query(VitalReading).filter(VitalReading.patient_id == user.linked_patient_id)
    all_rows = base_q.order_by(VitalReading.recorded_at.desc()).limit(300).all()
    all_dicts = [vital_to_dict(r, is_pregnant=is_pregnant) for r in all_rows]
    agg = compute_vitals_summary(all_dicts)

    filtered_q = base_q
    if metricType:
        filtered_q = filtered_q.filter(VitalReading.metric_type == metricType)
    if days:
        cutoff = cutoff_for_days(days)
        if cutoff is not None:
            filtered_q = filtered_q.filter(VitalReading.recorded_at >= cutoff)
    filtered_rows = filtered_q.order_by(VitalReading.recorded_at.desc()).limit(200).all()

    return {
        "readings": [vital_to_dict(r, is_pregnant=is_pregnant) for r in filtered_rows],
        "latestByMetric": agg["latestByMetric"],
        "summary": agg["summary"],
    }


@router.post("", status_code=201)
def create_vital_reading(
    payload: VitalCreateRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    if not user.linked_patient_id:
        raise HTTPException(status_code=403, detail="Patient profile not linked to account.")
    patient = db.get(Patient, user.linked_patient_id)
    if not patient or patient.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Patient profile not found.")

    validation_err = validate_vital_bounds(
        payload.metricType, payload.valuePrimary, payload.valueSecondary
    )
    if validation_err:
        raise HTTPException(status_code=422, detail=validation_err)

    is_pregnant = _patient_is_actively_pregnant(db, patient)
    classification = classify_vital(
        payload.metricType,
        payload.valuePrimary,
        payload.valueSecondary,
        payload.context,
        is_pregnant=is_pregnant,
    )
    row = VitalReading(
        id=create_id("vit"),
        patient_id=patient.id,
        user_id=user.sub,
        metric_type=payload.metricType,
        value_primary=float(payload.valuePrimary),
        value_secondary=float(payload.valueSecondary) if payload.metricType == "BP" and payload.valueSecondary is not None else None,
        unit=METRIC_UNITS[payload.metricType],
        context=(payload.context or "").strip() or None,
        status_level=classification["statusLevel"],
        status_label=classification["statusLabel"],
        notes=(payload.notes or "").strip() or None,
        recorded_at=parse_recorded_at(payload.recordedAt),
    )
    db.add(row)
    log_audit(
        db,
        "vital_reading",
        row.id,
        user.sub,
        user.role.value,
        "VITAL_READING_CREATED",
        {"metricType": row.metric_type, "statusLevel": row.status_level},
    )
    db.commit()
    db.refresh(row)

    out = vital_to_dict(row, is_pregnant=is_pregnant)
    return {
        "reading": out,
        "alert": {
            "statusLevel": classification["statusLevel"],
            "statusLabel": classification["statusLabel"],
            "alertMessage": classification["alertMessage"],
            "pregnancyWarning": classification["pregnancyWarning"],
            "disclaimer": CLINICAL_DISCLAIMER,
        },
    }


@router.delete("/{reading_id}")
def delete_vital_reading(
    reading_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    if not user.linked_patient_id:
        raise HTTPException(status_code=403, detail="Patient profile not linked to account.")
    row = db.get(VitalReading, reading_id)
    if not row:
        raise HTTPException(status_code=404, detail="Vital reading not found.")
    if row.patient_id != user.linked_patient_id:
        raise HTTPException(status_code=403, detail="You do not have permission to delete this reading.")

    log_audit(
        db,
        "vital_reading",
        row.id,
        user.sub,
        user.role.value,
        "VITAL_READING_DELETED",
        {"metricType": row.metric_type},
    )
    db.delete(row)
    db.commit()
    return {"deleted": True, "id": reading_id}
