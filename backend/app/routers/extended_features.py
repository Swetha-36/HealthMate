"""FastAPI routers covering all additional frontend demo features:
- 3-tier medical & pediatric taxonomy (/taxonomy/*, /specializations)
- Childcare (0-14y): preferences, specialties, problems, OTC meds, 0-3y vaccines,
  vaccine reviews, children's hospitals, pediatric doctors, and pediatric appointments (/childcare/*)
- Healthcare Services Directory & future-service inquiries (/services/*)
- Patient recent searches (/patients/me/recent-searches)
- Medicine reminder settings (/medicines/reminder-settings)
- Medmini capabilities status (/medmini/status)
"""
import secrets
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.db.session import get_db
from app.models.domain import Patient
from app.models.extended_features import (
    ChildcareAppointment,
    ChildcareOtcMedication,
    ChildcarePreference,
    ChildcareVaccineReview,
    ChildhoodVaccine,
    MedicalDomain,
    MedicalSpecialty,
    MedicineReminderSetting,
    PatientRecentSearch,
    PediatricDoctor,
    PediatricHospital,
    PediatricProblem,
    ServiceCategory,
    ServiceInquiry,
    ServiceItem,
)
from app.schemas.extended_features import (
    ChildcareAppointmentCancel,
    ChildcareAppointmentCreate,
    ChildcareAppointmentReschedule,
    ChildcarePreferencesUpdate,
    ChildcareVaccineReviewToggle,
    MedicineReminderSettingsUpdate,
    RecentSearchCreate,
    ServiceInquiryCreate,
)
from app.services.serializers import create_id, log_audit

router = APIRouter()
settings = get_settings()


def _require_patient_record(
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
) -> tuple[AuthPrincipal, Patient]:
    if not user.linked_patient_id:
        raise HTTPException(status_code=403, detail="Patient profile not linked to account.")
    patient = db.get(Patient, user.linked_patient_id)
    if not patient or patient.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    return user, patient


def _domain_out(row: MedicalDomain) -> dict:
    return {
        "id": row.id,
        "category": row.category,
        "label": row.label,
        "fullLabel": row.full_label,
        "shortDesc": row.short_desc or "",
        "coreSpecialties": row.core_specialties_json or [],
        "deepSubspecialties": row.deep_subspecialties_json or [],
        "subTags": row.sub_tags_json or [],
    }


def _specialty_out(row: MedicalSpecialty) -> dict:
    return {
        "id": row.id,
        "category": row.category,
        "domainId": row.domain_id,
        "domainLabel": row.domain_label,
        "specialty": row.specialty,
        "specialization": row.specialty,
        "shortTitle": row.short_title,
        "ageFocus": row.age_focus,
        "ageBands": row.age_bands_json or [],
        "clinicalFocus": row.clinical_focus or "",
        "subTags": row.sub_tags_json or [],
        "hospitalId": row.hospital_id,
    }


def _ped_appt_out(row: ChildcareAppointment) -> dict:
    return {
        "id": row.id,
        "bookingCode": row.booking_code,
        "patientId": row.patient_id,
        "patientName": row.patient_name,
        "doctorId": row.doctor_id,
        "doctorName": row.doctor_name,
        "specialty": row.specialty,
        "hospitalId": row.hospital_id,
        "hospitalName": row.hospital_name or "",
        "hospitalAddress": row.hospital_address or "",
        "date": row.appointment_date,
        "time": row.appointment_time,
        "consultationType": row.consultation_type,
        "reason": row.reason or "",
        "notes": row.notes or "",
        "status": row.status,
        "fee": row.fee,
        "currency": row.currency,
        "isChildcare": True,
        "createdAt": row.created_at.isoformat() if row.created_at else None,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


# ---------------------------------------------------------------------------
# 1. Medical Taxonomy & Specializations
# ---------------------------------------------------------------------------
@router.get("/taxonomy/domains", tags=["Medical Taxonomy"])
def list_medical_domains(
    category: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    rows = db.query(MedicalDomain).order_by(MedicalDomain.sort_order.asc()).all()
    if category:
        cat_low = category.strip().lower()
        if cat_low == "pediatrics":
            rows = [r for r in rows if r.category == "Pediatrics"]
        elif cat_low in ("adult", "universal"):
            rows = [r for r in rows if r.category != "Pediatrics"]
        else:
            rows = [r for r in rows if cat_low in r.category.lower()]
    return {"domains": [_domain_out(r) for r in rows]}


@router.get("/taxonomy/specialties", tags=["Medical Taxonomy"])
def list_medical_specialties(
    category: Optional[str] = Query(default=None),
    domainId: Optional[str] = Query(default=None),
    q: str = Query(default=""),
    db: Session = Depends(get_db),
):
    rows = db.query(MedicalSpecialty).order_by(MedicalSpecialty.sort_order.asc()).all()
    if category:
        cat_low = category.strip().lower()
        if cat_low in ("adult", "universal"):
            rows = [r for r in rows if r.category != "Pediatrics"]
        else:
            rows = [r for r in rows if cat_low in r.category.lower()]
    if domainId and domainId != "All":
        rows = [r for r in rows if r.domain_id == domainId]
    q_low = q.strip().lower()
    if q_low:
        rows = [
            r
            for r in rows
            if q_low
            in f"{r.specialty} {r.short_title} {r.clinical_focus or ''} {' '.join(r.sub_tags_json or [])}".lower()
        ]
    return {"specialties": [_specialty_out(r) for r in rows]}


@router.get("/specializations", tags=["Medical Taxonomy"])
def list_specializations_compat(db: Session = Depends(get_db)):
    domains = db.query(MedicalDomain).order_by(MedicalDomain.sort_order.asc()).all()
    specs = db.query(MedicalSpecialty).order_by(MedicalSpecialty.sort_order.asc()).all()
    return {
        "specializations": [s.specialty for s in specs],
        "domains": [_domain_out(d) for d in domains],
        "specialties": [_specialty_out(s) for s in specs],
    }


# ---------------------------------------------------------------------------
# 2. Childcare Mode (0-14y) Catalog & Patient Persistence
# ---------------------------------------------------------------------------
@router.get("/childcare/specialties", tags=["Childcare (0-14y)"])
def list_childcare_specialties(
    domainId: Optional[str] = Query(default=None),
    ageBand: str = Query(default="all"),
    q: str = Query(default=""),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(MedicalSpecialty)
        .filter(MedicalSpecialty.category == "Pediatrics")
        .order_by(MedicalSpecialty.sort_order.asc())
        .all()
    )
    if domainId and domainId != "All":
        rows = [r for r in rows if r.domain_id == domainId]
    if ageBand and ageBand != "all":
        rows = [r for r in rows if ageBand in (r.age_bands_json or [])]
    q_low = q.strip().lower()
    if q_low:
        rows = [
            r
            for r in rows
            if q_low
            in f"{r.specialty} {r.short_title} {r.clinical_focus or ''} {' '.join(r.sub_tags_json or [])}".lower()
        ]
    return {"specialties": [_specialty_out(r) for r in rows]}


@router.get("/childcare/problems", tags=["Childcare (0-14y)"])
def list_childcare_problems(
    ageBand: str = Query(default="all"),
    q: str = Query(default=""),
    db: Session = Depends(get_db),
):
    rows = db.query(PediatricProblem).order_by(PediatricProblem.sort_order.asc()).all()
    if ageBand and ageBand != "all":
        rows = [r for r in rows if ageBand in (r.age_bands_json or [])]
    q_low = q.strip().lower()
    if q_low:
        rows = [
            r
            for r in rows
            if q_low in f"{r.title} {r.problem_tag or ''} {r.subtitle or ''} {r.specialization}".lower()
        ]
    return {
        "problems": [
            {
                "id": r.id,
                "title": r.title,
                "problemTag": r.problem_tag,
                "subtitle": r.subtitle,
                "specialization": r.specialization,
                "ageBands": r.age_bands_json or [],
                "icon": r.icon,
                "tone": r.tone,
            }
            for r in rows
        ]
    }


@router.get("/childcare/otc-medications", tags=["Childcare (0-14y)"])
def list_childcare_otc_medications(
    category: str = Query(default="All OTC"),
    ageBand: str = Query(default="all"),
    q: str = Query(default=""),
    db: Session = Depends(get_db),
):
    rows = db.query(ChildcareOtcMedication).order_by(ChildcareOtcMedication.sort_order.asc()).all()
    if category and category != "All OTC":
        rows = [r for r in rows if r.category == category]
    if ageBand and ageBand != "all":
        rows = [r for r in rows if ageBand in (r.age_bands_json or [])]
    q_low = q.strip().lower()
    if q_low:
        rows = [
            r
            for r in rows
            if q_low in f"{r.name} {r.category} {r.treats or ''} {r.recommended_specialty}".lower()
        ]
    return {
        "medications": [
            {
                "id": r.id,
                "name": r.name,
                "category": r.category,
                "prescriptionRequired": bool(r.prescription_required),
                "ageRule": r.age_rule,
                "ageBands": r.age_bands_json or [],
                "treats": r.treats,
                "safeParentSteps": r.safe_parent_steps_json or [],
                "avoidWhen": r.avoid_when,
                "redFlagsToDoctor": r.red_flags_to_doctor,
                "recommendedSpecialty": r.recommended_specialty,
            }
            for r in rows
        ]
    }


@router.get("/childcare/vaccines", tags=["Childcare (0-14y)"])
def list_childhood_vaccines(
    milestoneKey: str = Query(default="all"),
    q: str = Query(default=""),
    db: Session = Depends(get_db),
):
    rows = db.query(ChildhoodVaccine).order_by(ChildhoodVaccine.sort_order.asc()).all()
    if milestoneKey and milestoneKey != "all":
        rows = [r for r in rows if r.milestone_key == milestoneKey]
    q_low = q.strip().lower()
    if q_low:
        rows = [
            r
            for r in rows
            if q_low
            in f"{r.vaccine_name} {' '.join(r.diseases_prevented_json or [])} {r.why_required}".lower()
        ]
    return {
        "vaccines": [
            {
                "id": r.id,
                "vaccineName": r.vaccine_name,
                "doseLabel": r.dose_label,
                "milestoneKey": r.milestone_key,
                "ageLabel": r.age_label,
                "route": r.route,
                "diseasesPrevented": r.diseases_prevented_json or [],
                "whyRequired": r.why_required,
                "typicalMildReactions": r.typical_mild_reactions,
                "whenToConsultDoctor": r.when_to_consult_doctor,
                "recommendedSpecialty": r.recommended_specialty,
            }
            for r in rows
        ]
    }


@router.get("/childcare/hospitals", tags=["Childcare (0-14y)"])
def list_pediatric_hospitals(
    facilityCode: Optional[str] = Query(default=None),
    q: str = Query(default=""),
    db: Session = Depends(get_db),
):
    rows = db.query(PediatricHospital).order_by(PediatricHospital.name.asc()).all()
    out = []
    q_low = q.strip().lower()
    for r in rows:
        item = r.raw_json or {
            "id": r.id,
            "name": r.name,
            "address": r.address,
            "city": r.city,
            "area": r.area,
            "facilities": r.facilities_json or [],
            "beds": r.beds_json or [],
            "isChildcare": True,
        }
        if facilityCode:
            fc = facilityCode.strip().lower()
            facs = item.get("facilities") or []
            if not any(
                (str(f.get("code") or f.get("facilityCode") or "").lower() == fc and f.get("available", True))
                for f in facs
                if isinstance(f, dict)
            ):
                continue
        if q_low and q_low not in f"{r.name} {r.address} {r.city} {r.area or ''} {r.description or ''}".lower():
            continue
        out.append(item)
    return {"hospitals": out}


@router.get("/childcare/doctors", tags=["Childcare (0-14y)"])
def list_pediatric_doctors(
    query: str = Query(default=""),
    q: str = Query(default=""),
    domainId: str = Query(default="All"),
    specialization: str = Query(default="All"),
    ageBand: str = Query(default="all"),
    consultationType: str = Query(default="All"),
    location: str = Query(default=""),
    maxFee: Optional[float] = Query(default=None, ge=0),
    minRating: Optional[float] = Query(default=None, ge=0, le=5),
    sortBy: str = Query(default="relevance"),
    db: Session = Depends(get_db),
):
    rows = db.query(PediatricDoctor).all()
    search_text = (query or q).strip().lower()
    tokens = [tok for tok in search_text.split() if tok]
    loc_low = location.strip().lower()

    results: list[dict] = []
    for r in rows:
        if ageBand and ageBand != "all" and ageBand not in (r.age_bands_json or []):
            continue
        if domainId and domainId != "All" and r.domain_id != domainId:
            continue
        if specialization and specialization != "All" and r.specialization.lower() != specialization.strip().lower():
            continue
        if consultationType and consultationType != "All" and consultationType not in (r.consultation_types_json or []):
            continue
        if loc_low:
            loc_hay = f"{r.city or ''} {r.area or ''} {r.hospital_name or ''}".lower()
            if loc_low not in loc_hay:
                continue
        eff_fee = (
            r.video_fee
            if consultationType == "Video"
            else (r.in_person_fee if consultationType == "In-Person" else min(r.in_person_fee, r.video_fee))
        )
        if maxFee is not None and maxFee > 0 and eff_fee > maxFee:
            continue
        if minRating is not None and minRating > 0 and r.rating < minRating:
            continue

        hay = " ".join(
            [
                r.full_name,
                r.specialization,
                r.domain,
                r.category,
                r.clinical_focus or "",
                r.hospital_name or "",
                r.city or "",
                r.area or "",
                " ".join(r.sub_tags_json or []),
                " ".join(r.diseases_json or []),
                " ".join(r.symptoms_json or []),
            ]
        ).lower()
        if tokens and not all(tok in hay for tok in tokens):
            continue

        doc_dict = dict(r.raw_json) if r.raw_json else {
            "id": r.id,
            "fullName": r.full_name,
            "category": r.category,
            "domainId": r.domain_id,
            "domain": r.domain,
            "specialization": r.specialization,
            "subTags": r.sub_tags_json or [],
        }
        doc_dict["effectiveFee"] = eff_fee
        results.append(doc_dict)

    if sortBy == "rating":
        results.sort(key=lambda d: (-(d.get("rating") or 0), -(d.get("reviewCount") or 0)))
    elif sortBy == "experience":
        results.sort(key=lambda d: -(d.get("experienceYears") or 0))
    elif sortBy == "fee_asc":
        results.sort(key=lambda d: d.get("effectiveFee") or 0)
    else:
        results.sort(key=lambda d: (-(d.get("rating") or 0), d.get("fullName") or ""))

    return {"doctors": results, "total": len(results)}


@router.get("/childcare/doctors/{doctor_id}", tags=["Childcare (0-14y)"])
def get_pediatric_doctor_detail(doctor_id: str, db: Session = Depends(get_db)):
    row = db.get(PediatricDoctor, doctor_id)
    if not row:
        raise HTTPException(status_code=404, detail="Pediatric doctor not found.")
    return {"doctor": row.raw_json or {"id": row.id, "fullName": row.full_name, "specialization": row.specialization}}


@router.get("/childcare/doctors/{doctor_id}/availability", tags=["Childcare (0-14y)"])
def get_pediatric_doctor_availability(
    doctor_id: str,
    date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    consultationType: str = Query(default="All"),
    db: Session = Depends(get_db),
):
    row = db.get(PediatricDoctor, doctor_id)
    if not row:
        raise HTTPException(status_code=404, detail="Pediatric doctor not found.")
    template = (
        (row.video_slot_template_json or [])
        if consultationType == "Video"
        else (row.slot_template_json or [])
    )
    booked = {
        a.appointment_time
        for a in db.query(ChildcareAppointment)
        .filter(
            ChildcareAppointment.doctor_id == doctor_id,
            ChildcareAppointment.appointment_date == date,
            ChildcareAppointment.status != "Cancelled",
        )
        .all()
    }
    available = [slot for slot in template if slot not in booked]
    return {"doctorId": doctor_id, "date": date, "availableSlots": available}


@router.get("/childcare/preferences", tags=["Childcare (0-14y)"])
def get_childcare_preferences(
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    row = db.query(ChildcarePreference).filter(ChildcarePreference.patient_id == patient.id).first()
    if not row:
        return {"enabled": False, "ageBand": "all", "updatedAt": None}
    return {
        "enabled": bool(row.enabled),
        "ageBand": row.age_band,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


@router.put("/childcare/preferences", tags=["Childcare (0-14y)"])
def update_childcare_preferences(
    payload: ChildcarePreferencesUpdate,
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    now = datetime.now(timezone.utc)
    row = db.query(ChildcarePreference).filter(ChildcarePreference.patient_id == patient.id).first()
    if row is None:
        row = ChildcarePreference(
            id=create_id("ccpref"),
            patient_id=patient.id,
            enabled=payload.enabled,
            age_band=payload.ageBand,
            updated_at=now,
        )
        db.add(row)
    else:
        row.enabled = payload.enabled
        row.age_band = payload.ageBand
        row.updated_at = now
    db.commit()
    db.refresh(row)
    return {
        "enabled": bool(row.enabled),
        "ageBand": row.age_band,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


@router.get("/childcare/vaccine-reviews", tags=["Childcare (0-14y)"])
def list_vaccine_reviews(
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    rows = db.query(ChildcareVaccineReview).filter(ChildcareVaccineReview.patient_id == patient.id).all()
    return {
        "reviews": [
            {
                "id": r.id,
                "vaccineId": r.vaccine_id,
                "reviewed": bool(r.reviewed),
                "notes": r.notes or "",
                "updatedAt": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in rows
        ]
    }


@router.post("/childcare/vaccine-reviews/toggle", tags=["Childcare (0-14y)"])
def toggle_vaccine_review(
    payload: ChildcareVaccineReviewToggle,
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    if not db.get(ChildhoodVaccine, payload.vaccineId):
        raise HTTPException(status_code=404, detail="Vaccine not found in catalog.")
    now = datetime.now(timezone.utc)
    row = (
        db.query(ChildcareVaccineReview)
        .filter(
            ChildcareVaccineReview.patient_id == patient.id,
            ChildcareVaccineReview.vaccine_id == payload.vaccineId,
        )
        .first()
    )
    if row is None:
        row = ChildcareVaccineReview(
            id=create_id("vrev"),
            patient_id=patient.id,
            vaccine_id=payload.vaccineId,
            reviewed=payload.reviewed,
            notes=payload.notes or "",
            updated_at=now,
        )
        db.add(row)
    else:
        row.reviewed = payload.reviewed
        row.notes = payload.notes if payload.notes is not None else row.notes
        row.updated_at = now
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "vaccineId": row.vaccine_id,
        "reviewed": bool(row.reviewed),
        "notes": row.notes or "",
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


@router.get("/childcare/appointments", tags=["Childcare (0-14y)"])
def list_childcare_appointments(
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    rows = (
        db.query(ChildcareAppointment)
        .filter(ChildcareAppointment.patient_id == patient.id)
        .order_by(ChildcareAppointment.appointment_date.asc(), ChildcareAppointment.appointment_time.asc())
        .all()
    )
    return {"appointments": [_ped_appt_out(r) for r in rows]}


@router.post("/childcare/appointments", status_code=status.HTTP_201_CREATED, tags=["Childcare (0-14y)"])
def book_childcare_appointment(
    payload: ChildcareAppointmentCreate,
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    user, patient = ctx
    doc = db.get(PediatricDoctor, payload.doctorId)
    if not doc:
        raise HTTPException(status_code=404, detail="Pediatric doctor not found.")
    conflict = (
        db.query(ChildcareAppointment)
        .filter(
            ChildcareAppointment.doctor_id == payload.doctorId,
            ChildcareAppointment.appointment_date == payload.date,
            ChildcareAppointment.appointment_time == payload.time,
            ChildcareAppointment.status != "Cancelled",
        )
        .first()
    )
    if conflict:
        raise HTTPException(status_code=409, detail="Selected pediatric slot is already booked.")

    fee = doc.video_fee if payload.consultationType == "Video" else doc.in_person_fee
    raw_doc = doc.raw_json or {}
    row = ChildcareAppointment(
        id=create_id("pappt"),
        booking_code=f"PED-{secrets.token_hex(3).upper()}",
        patient_id=patient.id,
        patient_name=patient.full_name,
        doctor_id=doc.id,
        doctor_name=doc.full_name,
        specialty=doc.specialization,
        hospital_id=doc.hospital_id,
        hospital_name=doc.hospital_name,
        hospital_address=raw_doc.get("hospitalAddress", ""),
        appointment_date=payload.date,
        appointment_time=payload.time,
        consultation_type=payload.consultationType,
        reason=payload.reason or "",
        notes=payload.notes or "",
        status="Upcoming",
        fee=fee,
        currency=doc.currency,
    )
    db.add(row)
    log_audit(db, "childcare_appointment", row.id, user.sub, user.role.value, "PED_APPT_BOOKED", {"doctorId": doc.id})
    db.commit()
    db.refresh(row)
    return _ped_appt_out(row)


@router.post("/childcare/appointments/{appointment_id}/reschedule", tags=["Childcare (0-14y)"])
def reschedule_childcare_appointment(
    appointment_id: str,
    payload: ChildcareAppointmentReschedule,
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    row = db.get(ChildcareAppointment, appointment_id)
    if not row or row.patient_id != patient.id:
        raise HTTPException(status_code=404, detail="Pediatric appointment not found.")
    conflict = (
        db.query(ChildcareAppointment)
        .filter(
            ChildcareAppointment.id != row.id,
            ChildcareAppointment.doctor_id == row.doctor_id,
            ChildcareAppointment.appointment_date == payload.date,
            ChildcareAppointment.appointment_time == payload.time,
            ChildcareAppointment.status != "Cancelled",
        )
        .first()
    )
    if conflict:
        raise HTTPException(status_code=409, detail="Selected pediatric slot is already booked.")
    row.appointment_date = payload.date
    row.appointment_time = payload.time
    row.status = "Upcoming"
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return _ped_appt_out(row)


@router.post("/childcare/appointments/{appointment_id}/cancel", tags=["Childcare (0-14y)"])
def cancel_childcare_appointment(
    appointment_id: str,
    payload: ChildcareAppointmentCancel,
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    row = db.get(ChildcareAppointment, appointment_id)
    if not row or row.patient_id != patient.id:
        raise HTTPException(status_code=404, detail="Pediatric appointment not found.")
    row.status = "Cancelled"
    if payload.reason:
        row.notes = f"{row.notes}\nCancelled: {payload.reason}".strip()
    row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return _ped_appt_out(row)


# ---------------------------------------------------------------------------
# 3. Healthcare Services Directory & Future Service Inquiries
# ---------------------------------------------------------------------------
def _category_out(cat: ServiceCategory, items: Optional[list[ServiceItem]] = None) -> dict:
    payload = {
        "id": cat.id,
        "title": cat.title,
        "subtitle": cat.subtitle or "",
        "icon": cat.icon,
        "route": cat.route,
        "keywords": cat.keywords_json or [],
        "enabled": bool(cat.enabled),
        "category": cat.category_type,
        "group": cat.group_name,
        "directShortcuts": cat.direct_shortcuts_json or [],
    }
    if items is not None:
        payload["items"] = [
            {
                "id": it.item_code,
                "title": it.title,
                "subtitle": it.subtitle or "",
                "icon": it.icon,
                "availability": it.availability,
                "targetType": it.target_type,
                "route": it.target_route,
                "params": it.params_json or {},
            }
            for it in items
        ]
    return payload


@router.get("/services/categories", tags=["Services Directory"])
def list_service_categories(q: str = Query(default=""), db: Session = Depends(get_db)):
    cats = db.query(ServiceCategory).order_by(ServiceCategory.sort_order.asc()).all()
    q_low = q.strip().lower()
    if q_low:
        cats = [
            c
            for c in cats
            if q_low in f"{c.title} {c.subtitle or ''} {' '.join(c.keywords_json or [])}".lower()
        ]
    return {"categories": [_category_out(c) for c in cats]}


@router.get("/services/categories/{slug}", tags=["Services Directory"])
def get_service_category(slug: str, db: Session = Depends(get_db)):
    cat = db.get(ServiceCategory, slug)
    if not cat:
        cat = db.query(ServiceCategory).filter(ServiceCategory.route == slug).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Service category not found.")
    items = (
        db.query(ServiceItem)
        .filter(ServiceItem.category_id == cat.id)
        .order_by(ServiceItem.sort_order.asc())
        .all()
    )
    return _category_out(cat, items)


@router.get("/services/search", tags=["Services Directory"])
def search_services_directory(q: str = Query(default=""), db: Session = Depends(get_db)):
    q_low = q.strip().lower()
    cats = db.query(ServiceCategory).order_by(ServiceCategory.sort_order.asc()).all()
    items = db.query(ServiceItem).order_by(ServiceItem.sort_order.asc()).all()
    matched_cats = [
        _category_out(c)
        for c in cats
        if not q_low or q_low in f"{c.title} {c.subtitle or ''} {' '.join(c.keywords_json or [])}".lower()
    ]
    matched_items = [
        {
            "id": it.item_code,
            "routeKey": it.route_key,
            "title": it.title,
            "subtitle": it.subtitle or "",
            "icon": it.icon,
            "availability": it.availability,
            "targetType": it.target_type,
            "route": it.target_route,
            "params": it.params_json or {},
        }
        for it in items
        if not q_low or q_low in f"{it.title} {it.subtitle or ''} {it.route_key}".lower()
    ]
    return {"query": q, "categories": matched_cats, "items": matched_items}


@router.post("/services/inquiries", status_code=status.HTTP_201_CREATED, tags=["Services Directory"])
def create_service_inquiry(
    payload: ServiceInquiryCreate,
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    row = ServiceInquiry(
        id=create_id("sinq"),
        patient_id=patient.id,
        route_key=payload.routeKey,
        item_code=payload.itemCode,
        notes=payload.notes or "",
        status="INTEREST_RECORDED",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "routeKey": row.route_key,
        "itemCode": row.item_code,
        "notes": row.notes or "",
        "status": row.status,
        "createdAt": row.created_at.isoformat() if row.created_at else None,
    }


@router.get("/services/inquiries", tags=["Services Directory"])
def list_service_inquiries(
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    rows = (
        db.query(ServiceInquiry)
        .filter(ServiceInquiry.patient_id == patient.id)
        .order_by(ServiceInquiry.created_at.desc())
        .all()
    )
    return {
        "inquiries": [
            {
                "id": r.id,
                "routeKey": r.route_key,
                "itemCode": r.item_code,
                "notes": r.notes or "",
                "status": r.status,
                "createdAt": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


# ---------------------------------------------------------------------------
# 4. Recent Searches & Medicine Reminder Settings
# ---------------------------------------------------------------------------
@router.get("/patients/me/recent-searches", tags=["Preferences & Search"])
def list_recent_searches(
    scope: str = Query(default="doctors"),
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    rows = (
        db.query(PatientRecentSearch)
        .filter(PatientRecentSearch.patient_id == patient.id, PatientRecentSearch.scope == scope)
        .order_by(PatientRecentSearch.searched_at.desc())
        .limit(8)
        .all()
    )
    return {"searches": [r.query for r in rows]}


@router.post("/patients/me/recent-searches", status_code=status.HTTP_201_CREATED, tags=["Preferences & Search"])
def add_recent_search(
    payload: RecentSearchCreate,
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    term = payload.query.strip()
    existing = (
        db.query(PatientRecentSearch)
        .filter(PatientRecentSearch.patient_id == patient.id, PatientRecentSearch.scope == payload.scope)
        .all()
    )
    for row in existing:
        if row.query.lower() == term.lower():
            db.delete(row)
    db.flush()
    db.add(
        PatientRecentSearch(
            id=create_id("rsch"),
            patient_id=patient.id,
            scope=payload.scope,
            query=term,
        )
    )
    db.commit()
    rows = (
        db.query(PatientRecentSearch)
        .filter(PatientRecentSearch.patient_id == patient.id, PatientRecentSearch.scope == payload.scope)
        .order_by(PatientRecentSearch.searched_at.desc())
        .all()
    )
    for stale in rows[8:]:
        db.delete(stale)
    if len(rows) > 8:
        db.commit()
    return {"searches": [r.query for r in rows[:8]]}


@router.delete("/patients/me/recent-searches", tags=["Preferences & Search"])
def clear_recent_searches(
    scope: str = Query(default="doctors"),
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    db.query(PatientRecentSearch).filter(
        PatientRecentSearch.patient_id == patient.id,
        PatientRecentSearch.scope == scope,
    ).delete()
    db.commit()
    return {"searches": []}


@router.delete("/patients/me/recent-searches/{term}", tags=["Preferences & Search"])
def remove_recent_search(
    term: str,
    scope: str = Query(default="doctors"),
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    rows = (
        db.query(PatientRecentSearch)
        .filter(PatientRecentSearch.patient_id == patient.id, PatientRecentSearch.scope == scope)
        .all()
    )
    for row in rows:
        if row.query.lower() == term.strip().lower():
            db.delete(row)
    db.commit()
    remaining = (
        db.query(PatientRecentSearch)
        .filter(PatientRecentSearch.patient_id == patient.id, PatientRecentSearch.scope == scope)
        .order_by(PatientRecentSearch.searched_at.desc())
        .limit(8)
        .all()
    )
    return {"searches": [r.query for r in remaining]}


@router.get("/medicines/reminder-settings", tags=["Preferences & Search"])
def get_medicine_reminder_settings(
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    row = (
        db.query(MedicineReminderSetting)
        .filter(MedicineReminderSetting.patient_id == patient.id)
        .first()
    )
    if not row:
        return {
            "soundEnabled": True,
            "vibrationEnabled": True,
            "vibrationPattern": "standard",
            "snoozeMinutesDefault": 15,
            "quietHoursStart": None,
            "quietHoursEnd": None,
        }
    return {
        "soundEnabled": bool(row.sound_enabled),
        "vibrationEnabled": bool(row.vibration_enabled),
        "vibrationPattern": row.vibration_pattern,
        "snoozeMinutesDefault": row.snooze_minutes_default,
        "quietHoursStart": row.quiet_hours_start,
        "quietHoursEnd": row.quiet_hours_end,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


@router.put("/medicines/reminder-settings", tags=["Preferences & Search"])
def update_medicine_reminder_settings(
    payload: MedicineReminderSettingsUpdate,
    ctx: tuple[AuthPrincipal, Patient] = Depends(_require_patient_record),
    db: Session = Depends(get_db),
):
    _user, patient = ctx
    now = datetime.now(timezone.utc)
    row = (
        db.query(MedicineReminderSetting)
        .filter(MedicineReminderSetting.patient_id == patient.id)
        .first()
    )
    if row is None:
        row = MedicineReminderSetting(
            id=create_id("mrem"),
            patient_id=patient.id,
            sound_enabled=payload.soundEnabled,
            vibration_enabled=payload.vibrationEnabled,
            vibration_pattern=payload.vibrationPattern,
            snooze_minutes_default=payload.snoozeMinutesDefault,
            quiet_hours_start=payload.quietHoursStart,
            quiet_hours_end=payload.quietHoursEnd,
            updated_at=now,
        )
        db.add(row)
    else:
        row.sound_enabled = payload.soundEnabled
        row.vibration_enabled = payload.vibrationEnabled
        row.vibration_pattern = payload.vibrationPattern
        row.snooze_minutes_default = payload.snoozeMinutesDefault
        row.quiet_hours_start = payload.quietHoursStart
        row.quiet_hours_end = payload.quietHoursEnd
        row.updated_at = now
    db.commit()
    db.refresh(row)
    return {
        "soundEnabled": bool(row.sound_enabled),
        "vibrationEnabled": bool(row.vibration_enabled),
        "vibrationPattern": row.vibration_pattern,
        "snoozeMinutesDefault": row.snooze_minutes_default,
        "quietHoursStart": row.quiet_hours_start,
        "quietHoursEnd": row.quiet_hours_end,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


# ---------------------------------------------------------------------------
# 5. Medmini Honest Capability Status
# ---------------------------------------------------------------------------
@router.get("/medmini/status", tags=["Medmini Assistant"])
def get_medmini_status():
    return {
        "name": "Medmini",
        "localGuidanceAvailable": True,
        "remoteProviderConfigured": bool((settings.gemini_api_key or "").strip()),
        "privacyMode": "LOCAL_READ_ONLY",
        "allowedRoutes": [
            "Home",
            "Medicines",
            "HealthRecords",
            "Appointments",
            "Profile",
            "EmergencyCard",
            "NearbyHospitals",
            "MedicalCare",
            "HomeHealthcare",
            "Pharmacy",
            "Diagnostics",
            "FamilyCare",
            "EmergencyServices",
            "ChildcareMeds",
            "ChildcareVaccines",
            "PregnancyCareHub",
        ],
    }
