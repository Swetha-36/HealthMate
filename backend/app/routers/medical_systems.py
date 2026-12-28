"""Unified Multi-System Medical Care Directory, Role Mapper & Intelligent Search Router."""
import json
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, selectinload

from app.db.session import get_db
from app.models.domain import Doctor, DoctorHospitalAssignment, Hospital
from app.models.medical_systems import MedicalSystem, MedicalSystemRole
from app.services.medical_systems_seed import RED_FLAG_KEYWORDS
from app.services.serializers import availability_by_doctor, hydrate_doctors, hydrate_hospital

router = APIRouter(tags=["Multi-System Medical Care Directory"])

DEFAULT_HYD_LAT = 17.4156
DEFAULT_HYD_LNG = 78.4090


def _json_list(raw: Optional[str], fallback: Optional[list[str]] = None) -> list[str]:
    if not raw:
        return list(fallback or [])
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x) for x in parsed if x is not None]
    except Exception:
        pass
    return list(fallback or [])


def _role_out(role: MedicalSystemRole) -> dict[str, Any]:
    return {
        "id": role.id,
        "systemKey": role.system_key,
        "roleKey": role.role_key,
        "title": role.title,
        "subtitle": role.subtitle,
        "treatsKeywords": _json_list(role.treats_keywords_json),
        "displayOrder": role.display_order,
    }


def _system_out(
    sys_row: MedicalSystem,
    roles: list[MedicalSystemRole],
    doctor_count: int,
    hospital_count: int,
) -> dict[str, Any]:
    return {
        "key": sys_row.key,
        "name": sys_row.name,
        "shortLabel": sys_row.short_label,
        "degrees": sys_row.degrees,
        "councilName": sys_row.council_name,
        "bestSuitedFor": sys_row.best_suited_for,
        "emergencyCapable": bool(sys_row.emergency_capable),
        "scopeDisclaimer": sys_row.scope_disclaimer,
        "keywords": _json_list(sys_row.keywords_json),
        "displayOrder": sys_row.display_order,
        "doctorCount": doctor_count,
        "hospitalCount": hospital_count,
        "roles": [_role_out(r) for r in sorted(roles, key=lambda x: x.display_order)],
    }


def _detect_emergency(q_low: str) -> dict[str, Any]:
    matched = [kw for kw in RED_FLAG_KEYWORDS if kw in q_low] if q_low else []
    if matched:
        return {
            "triggered": True,
            "matchedKeywords": matched,
            "message": (
                "Acute emergency symptoms detected. Please use Emergency SOS or proceed "
                "immediately to the nearest 24/7 Allopathy ER hospital."
            ),
            "recommendedAction": "EmergencySos",
        }
    return {
        "triggered": False,
        "matchedKeywords": [],
        "message": "",
        "recommendedAction": None,
    }


def _load_hydrated_hospitals(
    db: Session,
    lat: Optional[float],
    lng: Optional[float],
) -> list[dict[str, Any]]:
    rows = (
        db.query(Hospital)
        .filter(Hospital.deleted_at.is_(None))
        .options(
            selectinload(Hospital.beds),
            selectinload(Hospital.photos),
            selectinload(Hospital.facilities),
            selectinload(Hospital.equipment),
            selectinload(Hospital.doctor_assignments).joinedload(DoctorHospitalAssignment.doctor),
        )
        .order_by(Hospital.name.asc())
        .all()
    )
    doc_ids = {link.doctor_id for row in rows for link in row.doctor_assignments}
    hours = availability_by_doctor(db, doc_ids)
    return [hydrate_hospital(db, row, lat, lng, availability=hours) for row in rows]


@router.get("/medical-systems")
def list_medical_systems(db: Session = Depends(get_db)):
    systems = db.query(MedicalSystem).order_by(MedicalSystem.display_order.asc()).all()
    roles = db.query(MedicalSystemRole).order_by(MedicalSystemRole.display_order.asc()).all()
    doctors = db.query(Doctor).filter(Doctor.deleted_at.is_(None)).all()
    hospitals = db.query(Hospital).filter(Hospital.deleted_at.is_(None)).all()

    roles_by_sys: dict[str, list[MedicalSystemRole]] = {}
    for r in roles:
        roles_by_sys.setdefault(r.system_key, []).append(r)

    doc_counts: dict[str, int] = {}
    for d in doctors:
        key = d.medical_system_key or "allopathy"
        doc_counts[key] = doc_counts.get(key, 0) + 1

    hosp_counts: dict[str, int] = {}
    for h in hospitals:
        for sys_key in _json_list(h.supported_systems_json, ["allopathy"]):
            hosp_counts[sys_key] = hosp_counts.get(sys_key, 0) + 1

    return {
        "systems": [
            _system_out(
                s,
                roles_by_sys.get(s.key, []),
                doc_counts.get(s.key, 0),
                hosp_counts.get(s.key, 0),
            )
            for s in systems
        ]
    }


@router.get("/medical-systems/{system_key}")
def get_medical_system_detail(
    system_key: str,
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    db: Session = Depends(get_db),
):
    key = system_key.strip().lower()
    sys_row = db.get(MedicalSystem, key)
    if not sys_row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medical system not found.")

    roles = (
        db.query(MedicalSystemRole)
        .filter(MedicalSystemRole.system_key == key)
        .order_by(MedicalSystemRole.display_order.asc())
        .all()
    )
    doc_rows = (
        db.query(Doctor)
        .filter(Doctor.deleted_at.is_(None), Doctor.medical_system_key == key)
        .order_by(Doctor.rating.desc(), Doctor.full_name.asc())
        .all()
    )
    doctors = hydrate_doctors(db, doc_rows, lat, lng)
    hospitals = [
        h
        for h in _load_hydrated_hospitals(db, lat, lng)
        if key in (h.get("supportedSystems") or ["allopathy"])
    ]
    if lat is not None and lng is not None:
        hospitals.sort(key=lambda h: h["distanceKm"] if h["distanceKm"] is not None else 999999.0)

    return {
        "system": _system_out(sys_row, roles, len(doctors), len(hospitals)),
        "doctors": doctors,
        "hospitals": hospitals,
    }


@router.get("/search/care-directory")
def search_care_directory(
    q: str = Query(default=""),
    system: str = Query(default=""),
    role: str = Query(default=""),
    consultation_mode: str = Query(default="all"),
    language: str = Query(default=""),
    available_today: bool = Query(default=False),
    integrated_only: bool = Query(default=False),
    max_fee_inr: Optional[float] = Query(default=None, ge=0),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    sort: str = Query(default="relevance"),
    db: Session = Depends(get_db),
):
    q_low = q.strip().lower()
    sys_filter = system.strip().lower()
    if sys_filter == "all":
        sys_filter = ""
    role_filter = role.strip().lower()
    if role_filter == "all":
        role_filter = ""
    lang_filter = language.strip().lower()
    if lang_filter == "any":
        lang_filter = ""
    mode_filter = consultation_mode.strip().lower()

    ref_lat = lat if lat is not None else DEFAULT_HYD_LAT
    ref_lng = lng if lng is not None else DEFAULT_HYD_LNG

    emergency_alert = _detect_emergency(q_low)

    systems = db.query(MedicalSystem).order_by(MedicalSystem.display_order.asc()).all()
    roles = db.query(MedicalSystemRole).order_by(MedicalSystemRole.display_order.asc()).all()
    doc_rows = db.query(Doctor).filter(Doctor.deleted_at.is_(None)).all()
    all_doctors = hydrate_doctors(db, doc_rows, ref_lat, ref_lng)
    all_hospitals = _load_hydrated_hospitals(db, ref_lat, ref_lng)

    sys_map = {s.key: s for s in systems}
    roles_by_sys: dict[str, list[MedicalSystemRole]] = {}
    for r in roles:
        roles_by_sys.setdefault(r.system_key, []).append(r)

    doc_counts: dict[str, int] = {}
    for d in all_doctors:
        k = d.get("medicalSystemKey") or "allopathy"
        doc_counts[k] = doc_counts.get(k, 0) + 1
    hosp_counts: dict[str, int] = {}
    for h in all_hospitals:
        for k in h.get("supportedSystems") or ["allopathy"]:
            hosp_counts[k] = hosp_counts.get(k, 0) + 1

    # 1. Score matching systems & roles
    tokens = [t for t in q_low.split() if len(t) > 1]
    matched_system_keys: set[str] = set()
    matched_systems: list[dict[str, Any]] = []
    for s in systems:
        kws = [k.lower() for k in _json_list(s.keywords_json)]
        if not q_low:
            if not sys_filter or s.key == sys_filter:
                matched_systems.append(_system_out(s, roles_by_sys.get(s.key, []), doc_counts.get(s.key, 0), hosp_counts.get(s.key, 0)))
            continue
        hay = f"{s.key} {s.name} {s.short_label} {s.degrees} {s.council_name} {s.best_suited_for} {' '.join(kws)}".lower()
        if (q_low in hay) or any(k in q_low for k in kws) or (tokens and all(t in hay for t in tokens)):
            matched_system_keys.add(s.key)
            matched_systems.append(_system_out(s, roles_by_sys.get(s.key, []), doc_counts.get(s.key, 0), hosp_counts.get(s.key, 0)))

    matched_role_keys: set[str] = set()
    matched_roles: list[dict[str, Any]] = []
    for r in roles:
        if sys_filter and r.system_key != sys_filter:
            continue
        rkws = [k.lower() for k in _json_list(r.treats_keywords_json)]
        if not q_low:
            if sys_filter:
                matched_roles.append(_role_out(r))
            continue
        rhay = f"{r.role_key} {r.title} {r.subtitle} {' '.join(rkws)}".lower()
        if (q_low in rhay) or any(k in q_low for k in rkws) or (tokens and all(t in rhay for t in tokens)):
            matched_role_keys.add(r.role_key)
            matched_system_keys.add(r.system_key)
            matched_roles.append(_role_out(r))

    # 2. Score & filter doctors
    scored_doctors: list[dict[str, Any]] = []
    for doc in all_doctors:
        d_sys = doc.get("medicalSystemKey") or "allopathy"
        d_role = doc.get("roleKey") or ""
        sys_obj = sys_map.get(d_sys)
        if sys_filter and d_sys != sys_filter:
            continue
        if role_filter and not (
            d_role.lower() == role_filter or d_role.lower().endswith(f"_{role_filter}")
        ):
            continue
        if mode_filter == "video" and "Video" not in (doc.get("consultationTypes") or []):
            continue
        if mode_filter in {"in_person", "in-person"} and "In-Person" not in (doc.get("consultationTypes") or []):
            continue
        if lang_filter and not any(lang_filter in str(lg).lower() for lg in (doc.get("languages") or [])):
            continue
        if available_today and (doc.get("currentStatus") == "Off Duty"):
            continue
        eff_fee = (
            doc.get("videoFee")
            if mode_filter == "video"
            else (doc.get("inPersonFee") if mode_filter in {"in_person", "in-person"} else min(doc.get("inPersonFee") or 0, doc.get("videoFee") or 0))
        )
        if max_fee_inr is not None and (eff_fee or 0) > max_fee_inr:
            continue

        score = 0
        if q_low:
            treats = [k.lower() for k in (doc.get("treatsKeywords") or [])]
            spec_low = f"{doc.get('specialization') or ''} {d_role}".lower()
            sys_hay = f"{sys_obj.name} {sys_obj.short_label} {d_sys}" if sys_obj else d_sys
            sys_hay = sys_hay.lower()
            deg_name = f"{doc.get('fullName') or ''} {doc.get('degreeQualification') or ''} {doc.get('qualifications') or ''}".lower()
            hosp_sum = f"{doc.get('hospitalName') or ''} {doc.get('roleSummary') or ''} {doc.get('about') or ''}".lower()

            if any(q_low in k or k in q_low for k in treats):
                score += 40
            if q_low in spec_low or (d_role and d_role in matched_role_keys):
                score += 35
            if q_low in sys_hay or (d_sys in matched_system_keys and (q_low in sys_hay or not score)):
                score += 25
            if q_low in deg_name:
                score += 20
            if q_low in hosp_sum:
                score += 12
            if tokens:
                combined = f"{' '.join(treats)} {spec_low} {sys_hay} {deg_name} {hosp_sum}"
                token_hits = sum(1 for t in tokens if t in combined)
                if token_hits == len(tokens):
                    score += 15
            if emergency_alert["triggered"] and d_sys == "allopathy" and doc.get("emergencyAvailable"):
                score += 50
            if score == 0:
                continue
        else:
            score = 1

        scored_doctors.append(
            {
                **doc,
                "medicalSystemName": sys_obj.short_label if sys_obj else "Allopathy",
                "scopeDisclaimer": sys_obj.scope_disclaimer if sys_obj else "",
                "effectiveFee": eff_fee,
                "relevanceScore": score,
            }
        )

    if sort == "nearest":
        scored_doctors.sort(key=lambda d: (d.get("distanceKm") if d.get("distanceKm") is not None else 999999.0, -(d.get("rating") or 0)))
    elif sort == "fee_low":
        scored_doctors.sort(key=lambda d: (d.get("effectiveFee") or 0, -(d.get("rating") or 0)))
    elif sort == "rating":
        scored_doctors.sort(key=lambda d: (-(d.get("rating") or 0), -(d.get("reviewCount") or 0)))
    else:
        scored_doctors.sort(key=lambda d: (-(d.get("relevanceScore") or 0), d.get("distanceKm") if d.get("distanceKm") is not None else 999999.0, -(d.get("rating") or 0)))

    # 3. Filter & sort nearest supporting hospitals
    target_systems: set[str] = set()
    if emergency_alert["triggered"]:
        target_systems = {"allopathy"}
    elif sys_filter:
        target_systems = {sys_filter}
    elif matched_system_keys:
        target_systems = set(matched_system_keys)

    matched_hospitals: list[dict[str, Any]] = []
    for h in all_hospitals:
        h_sys = set(h.get("supportedSystems") or ["allopathy"])
        if integrated_only and len(h_sys) < 2:
            continue
        if emergency_alert["triggered"] and not (h.get("emergencyAvailable") and "allopathy" in h_sys):
            continue
        if target_systems and not (h_sys & target_systems):
            if not (q_low and q_low in f"{h['name']} {h.get('area') or ''} {h.get('facilityType') or ''}".lower()):
                continue
        matched_hospitals.append(h)

    matched_hospitals.sort(
        key=lambda h: (
            0 if (emergency_alert["triggered"] and h.get("emergencyAvailable")) else 1,
            h["distanceKm"] if h["distanceKm"] is not None else 999999.0,
        )
    )

    return {
        "emergencyAlert": emergency_alert,
        "matchedSystems": matched_systems,
        "matchedRoles": matched_roles,
        "doctors": scored_doctors,
        "nearestHospitals": matched_hospitals,
        "totalDoctors": len(scored_doctors),
        "totalHospitals": len(matched_hospitals),
    }
