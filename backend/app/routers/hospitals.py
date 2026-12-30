"""Hospital management & PostGIS spatial hospital discovery router."""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, selectinload

from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.db.session import get_db
from app.db.spatial import is_postgres, st_dwithin_km_expr, to_wkt_point
from app.models.domain import (
    Doctor,
    DoctorAvailability,
    DoctorHospitalAssignment,
    Hospital,
    HospitalBed,
    HospitalEquipment,
    HospitalFacility,
    HospitalPhoto,
    User,
)
from app.schemas.hospital import (
    EquipmentCreate,
    EquipmentUpdate,
    HospitalBedsUpdate,
    HospitalCreate,
    HospitalDoctorAssign,
    HospitalFacilitiesUpdate,
    HospitalPhotoCreate,
    HospitalUpdate,
)
from app.services.serializers import availability_by_doctor, create_id, hydrate_hospital, log_audit

router = APIRouter(prefix="/hospitals", tags=["Hospitals & Discovery"])


def _check_hospital_admin_scope(user: AuthPrincipal, hospital_id: str) -> None:
    if user.linked_hospital_id and user.linked_hospital_id != hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: You may only manage your assigned hospital.",
        )


def _search_hospitals_impl(
    db: Session,
    lat: Optional[float],
    lng: Optional[float],
    q: str,
    city_or_pin: str,
    emergency_only: bool,
    open_only: bool,
    max_distance_km: Optional[float],
    min_beds: int,
    facility: str,
    specialization: str,
    medical_system: str = "",
) -> list[dict]:
    query = db.query(Hospital).filter(Hospital.deleted_at.is_(None))
    if emergency_only:
        query = query.filter(Hospital.emergency_available.is_(True))
    if open_only:
        query = query.filter(Hospital.is_open.is_(True))
    if is_postgres(db) and lat is not None and lng is not None and max_distance_km:
        query = query.filter(st_dwithin_km_expr(Hospital.location, lat, lng, max_distance_km))

    rows = query.options(
        selectinload(Hospital.beds), selectinload(Hospital.photos),
        selectinload(Hospital.facilities), selectinload(Hospital.equipment),
        selectinload(Hospital.doctor_assignments).joinedload(DoctorHospitalAssignment.doctor),
    ).order_by(Hospital.name.asc()).all()
    ids = {link.doctor_id for row in rows for link in row.doctor_assignments}
    hours = availability_by_doctor(db, ids)
    hydrated = [hydrate_hospital(db, row, lat, lng, availability=hours) for row in rows]

    q_low = q.strip().lower()
    loc_low = city_or_pin.strip().lower()
    fac_low = facility.strip().lower()
    spec_low = specialization.strip().lower()

    filtered = []
    for h in hydrated:
        if q_low:
            hay = " ".join(
                [
                    h["name"],
                    h["address"],
                    h["city"],
                    h["area"],
                    h["pinCode"],
                    *[f["label"] for f in h["facilities"] if f["available"]],
                    *[f"{d['fullName']} {d['specialization']}" for d in h["doctors"]],
                ]
            ).lower()
            if q_low not in hay:
                continue
        if loc_low:
            loc_hay = f"{h['city']} {h['area']} {h['pinCode']} {h['address']}".lower()
            if loc_low not in loc_hay:
                continue
        if min_beds > 0 and h["bedSummary"]["availableBeds"] < min_beds:
            continue
        if max_distance_km and h["distanceKm"] is not None and h["distanceKm"] > max_distance_km:
            continue
        if fac_low and fac_low != "all":
            if not any(
                f["available"] and (f["code"].lower() == fac_low or fac_low in f["label"].lower())
                for f in h["facilities"]
            ):
                continue
        if spec_low and spec_low != "all":
            if not any(spec_low in (d.get("specialization") or "").lower() for d in h["doctors"]):
                continue
        sys_low = medical_system.strip().lower()
        if sys_low and sys_low != "all":
            if sys_low not in [str(x).lower() for x in (h.get("supportedSystems") or ["allopathy"])]:
                continue
        filtered.append(h)

    if lat is not None and lng is not None:
        filtered.sort(key=lambda item: item["distanceKm"] if item["distanceKm"] is not None else 999999)
    return filtered


@router.get("")
def list_hospitals(
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    q: str = Query(default=""),
    cityOrPin: str = Query(default=""),
    emergencyOnly: bool = Query(default=False),
    openOnly: bool = Query(default=False),
    maxDistanceKm: Optional[float] = Query(default=None, gt=0),
    minBeds: int = Query(default=0, ge=0),
    facility: str = Query(default=""),
    specialization: str = Query(default=""),
    medical_system: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    results = _search_hospitals_impl(
        db, lat, lng, q, cityOrPin, emergencyOnly, openOnly, maxDistanceKm, minBeds, facility, specialization, medical_system
    )
    total = len(results)
    return {"hospitals": results[offset : offset + limit], "pagination": {"limit": limit, "offset": offset, "total": total}}


@router.get("/nearby")
def nearby_hospitals(
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    radiusKm: float = Query(default=25.0, gt=0, le=200),
    emergencyOnly: bool = Query(default=False),
    openOnly: bool = Query(default=False),
    minBeds: int = Query(default=0, ge=0),
    facility: str = Query(default=""),
    specialization: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    results = _search_hospitals_impl(
        db, lat, lng, "", "", emergencyOnly, openOnly, radiusKm, minBeds, facility, specialization
    )
    total = len(results)
    return {
        "hospitals": results[offset : offset + limit],
        "radiusKm": radiusKm,
        "pagination": {"limit": limit, "offset": offset, "total": total},
    }


@router.get("/{hospital_id}")
def get_hospital(
    hospital_id: str,
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    db: Session = Depends(get_db),
):
    hosp = db.get(Hospital, hospital_id)
    if not hosp or hosp.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found.")
    return {"hospital": hydrate_hospital(db, hosp, lat, lng)}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_hospital(
    payload: HospitalCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    hosp = Hospital(
        id=create_id("hosp"),
        admin_user_id=user.sub,
        name=payload.name.strip(),
        logo_uri=payload.logoUri,
        address=payload.address.strip(),
        city=payload.city.strip(),
        area=payload.area.strip(),
        pin_code=payload.pinCode.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        location=to_wkt_point(payload.latitude, payload.longitude),
        phone=payload.phone.strip(),
        email=payload.email.strip(),
        description=payload.description.strip(),
        operating_hours=payload.operatingHours.strip(),
        is_open=payload.isOpen,
        emergency_available=payload.emergencyAvailable,
    )
    db.add(hosp)
    db.flush()
    for cat in ("ICU", "General", "Emergency"):
        db.add(
            HospitalBed(
                id=create_id("bed"),
                hospital_id=hosp.id,
                category=cat,
                total_beds=0,
                occupied_beds=0,
                available_beds=0,
            )
        )
    db_user = db.get(User, user.sub)
    if db_user:
        db_user.linked_hospital_id = hosp.id
    log_audit(db, "hospital", hosp.id, user.sub, user.role.value, "HOSPITAL_CREATED", {"name": hosp.name})
    db.commit()
    db.refresh(hosp)
    return {"hospital": hydrate_hospital(db, hosp)}


@router.put("/{hospital_id}")
def update_hospital(
    hospital_id: str,
    payload: HospitalUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    _check_hospital_admin_scope(user, hospital_id)
    hosp = db.get(Hospital, hospital_id)
    if not hosp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found.")

    updates = payload.model_dump(exclude_unset=True)
    field_map = {
        "name": "name",
        "logoUri": "logo_uri",
        "address": "address",
        "city": "city",
        "area": "area",
        "pinCode": "pin_code",
        "latitude": "latitude",
        "longitude": "longitude",
        "phone": "phone",
        "email": "email",
        "description": "description",
        "operatingHours": "operating_hours",
        "isOpen": "is_open",
        "emergencyAvailable": "emergency_available",
    }
    for k, col in field_map.items():
        if k in updates:
            val = updates[k]
            setattr(hosp, col, val.strip() if isinstance(val, str) else val)
    hosp.location = to_wkt_point(hosp.latitude, hosp.longitude)
    log_audit(db, "hospital", hospital_id, user.sub, user.role.value, "HOSPITAL_UPDATED", {"fields": list(updates.keys())})
    db.commit()
    db.refresh(hosp)
    return {"hospital": hydrate_hospital(db, hosp)}


@router.post("/{hospital_id}/photos", status_code=status.HTTP_201_CREATED)
def add_hospital_photo(
    hospital_id: str,
    payload: HospitalPhotoCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    _check_hospital_admin_scope(user, hospital_id)
    hosp = db.get(Hospital, hospital_id)
    if not hosp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found.")
    db.add(HospitalPhoto(id=create_id("hph"), hospital_id=hospital_id, photo_uri=payload.uri, caption=payload.caption))
    db.commit()
    db.refresh(hosp)
    return {"hospital": hydrate_hospital(db, hosp)}


@router.delete("/{hospital_id}/photos/{photo_id}")
def delete_hospital_photo(
    hospital_id: str,
    photo_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    _check_hospital_admin_scope(user, hospital_id)
    photo = db.query(HospitalPhoto).filter(HospitalPhoto.id == photo_id, HospitalPhoto.hospital_id == hospital_id).first()
    if not photo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not found.")
    db.delete(photo)
    db.commit()
    hosp = db.get(Hospital, hospital_id)
    if not hosp:
        raise HTTPException(404, "Hospital not found.")
    return {"hospital": hydrate_hospital(db, hosp)}


@router.put("/{hospital_id}/facilities")
def update_facilities(
    hospital_id: str,
    payload: HospitalFacilitiesUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    _check_hospital_admin_scope(user, hospital_id)
    hosp = db.get(Hospital, hospital_id)
    if not hosp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found.")

    db.query(HospitalFacility).filter(HospitalFacility.hospital_id == hospital_id).delete()
    has_er = False
    for f in payload.facilities:
        if f.code == "emergency" and f.available:
            has_er = True
        db.add(
            HospitalFacility(
                id=create_id("fac"),
                hospital_id=hospital_id,
                facility_code=f.code.strip(),
                label=f.label.strip(),
                available=f.available,
                details=f.details.strip(),
            )
        )
    if any(f.code == "emergency" for f in payload.facilities):
        hosp.emergency_available = has_er
    db.commit()
    db.refresh(hosp)
    return {"hospital": hydrate_hospital(db, hosp)}


@router.post("/{hospital_id}/equipment", status_code=status.HTTP_201_CREATED)
def add_equipment(
    hospital_id: str,
    payload: EquipmentCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    _check_hospital_admin_scope(user, hospital_id)
    hosp = db.get(Hospital, hospital_id)
    if not hosp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found.")
    db.add(
        HospitalEquipment(
            id=create_id("eq"),
            hospital_id=hospital_id,
            name=payload.name.strip(),
            category=payload.category.strip(),
            total_quantity=payload.totalQuantity,
            available_quantity=payload.availableQuantity,
            status=payload.status,
        )
    )
    db.commit()
    db.refresh(hosp)
    return {"hospital": hydrate_hospital(db, hosp)}


@router.put("/{hospital_id}/equipment/{eq_id}")
def update_equipment(
    hospital_id: str,
    eq_id: str,
    payload: EquipmentUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    _check_hospital_admin_scope(user, hospital_id)
    eq = db.query(HospitalEquipment).filter(HospitalEquipment.id == eq_id, HospitalEquipment.hospital_id == hospital_id).first()
    if not eq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Equipment item not found.")

    total_qty = payload.totalQuantity if payload.totalQuantity is not None else eq.total_quantity
    avail_qty = payload.availableQuantity if payload.availableQuantity is not None else eq.available_quantity
    if avail_qty > total_qty:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Available quantity cannot exceed total quantity.")

    if payload.name is not None:
        eq.name = payload.name.strip()
    if payload.category is not None:
        eq.category = payload.category.strip()
    eq.total_quantity = total_qty
    eq.available_quantity = avail_qty
    if payload.status is not None:
        eq.status = payload.status
    db.commit()
    hosp = db.get(Hospital, hospital_id)
    if not hosp:
        raise HTTPException(404, "Hospital not found.")
    return {"hospital": hydrate_hospital(db, hosp)}


@router.delete("/{hospital_id}/equipment/{eq_id}")
def delete_equipment(
    hospital_id: str,
    eq_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    _check_hospital_admin_scope(user, hospital_id)
    eq = db.query(HospitalEquipment).filter(HospitalEquipment.id == eq_id, HospitalEquipment.hospital_id == hospital_id).first()
    if not eq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Equipment item not found.")
    db.delete(eq)
    db.commit()
    hosp = db.get(Hospital, hospital_id)
    if not hosp:
        raise HTTPException(404, "Hospital not found.")
    return {"hospital": hydrate_hospital(db, hosp)}


@router.put("/{hospital_id}/beds")
def update_beds(
    hospital_id: str,
    payload: HospitalBedsUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    _check_hospital_admin_scope(user, hospital_id)
    hosp = db.get(Hospital, hospital_id)
    if not hosp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found.")

    for item in payload.beds:
        avail = item.totalBeds - item.occupiedBeds
        bed_q = db.query(HospitalBed).filter(
            HospitalBed.hospital_id == hospital_id,
            HospitalBed.category == item.category,
        )
        if is_postgres(db):
            bed_q = bed_q.with_for_update()
        existing = bed_q.first()
        if existing:
            existing.total_beds = item.totalBeds
            existing.occupied_beds = item.occupiedBeds
            existing.available_beds = avail
        else:
            db.add(
                HospitalBed(
                    id=create_id("bed"),
                    hospital_id=hospital_id,
                    category=item.category,
                    total_beds=item.totalBeds,
                    occupied_beds=item.occupiedBeds,
                    available_beds=avail,
                )
            )
    log_audit(db, "hospital", hospital_id, user.sub, user.role.value, "BEDS_UPDATED", {"categories": [b.category for b in payload.beds]})
    db.commit()
    db.refresh(hosp)
    return {"hospital": hydrate_hospital(db, hosp)}


@router.post("/{hospital_id}/doctors")
@router.put("/{hospital_id}/doctors/{doctor_id}")
def assign_or_update_doctor(
    hospital_id: str,
    payload: HospitalDoctorAssign,
    doctor_id: Optional[str] = None,
    user: AuthPrincipal = Depends(require_roles(UserRole.HOSPITAL_ADMIN)),
    db: Session = Depends(get_db),
):
    _check_hospital_admin_scope(user, hospital_id)
    hosp = db.get(Hospital, hospital_id)
    if not hosp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found.")

    target_doc_id = doctor_id or payload.doctorId
    doc = db.get(Doctor, target_doc_id) if target_doc_id else None
    if not doc:
        if not payload.fullName or not payload.specialization:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Doctor name and specialization are required for new doctor assignment.",
            )
        doc = Doctor(
            id=target_doc_id or create_id("doc"),
            full_name=payload.fullName.strip(),
            specialization=payload.specialization.strip(),
            qualifications=payload.qualifications.strip(),
            experience_years=payload.experienceYears,
            in_person_fee=payload.inPersonFee,
            video_fee=payload.videoFee,
            phone=payload.phone.strip(),
            about=payload.about.strip(),
            emergency_available=bool(payload.emergencyAvailable),
        )
        db.add(doc)
        db.flush()
    elif payload.emergencyAvailable is not None:
        doc.emergency_available = payload.emergencyAvailable

    assign = (
        db.query(DoctorHospitalAssignment)
        .filter(
            DoctorHospitalAssignment.doctor_id == doc.id,
            DoctorHospitalAssignment.hospital_id == hospital_id,
        )
        .first()
    )
    if assign:
        assign.consultation_timings = payload.consultationTimings
        assign.working_days = payload.workingDays
        if payload.emergencyAvailable is not None:
            assign.emergency_on_call = payload.emergencyAvailable
    else:
        db.add(
            DoctorHospitalAssignment(
                id=create_id("dha"),
                doctor_id=doc.id,
                hospital_id=hospital_id,
                is_primary=payload.isPrimary,
                consultation_timings=payload.consultationTimings,
                working_days=payload.workingDays,
                emergency_on_call=bool(payload.emergencyAvailable),
                status="Active",
            )
        )

    avail = db.query(DoctorAvailability).filter(DoctorAvailability.doctor_id == doc.id).first()
    if avail:
        avail.hospital_id = hospital_id
        avail.consultation_types = payload.consultationTypes
        avail.current_status = payload.currentStatus
    else:
        db.add(
            DoctorAvailability(
                id=create_id("dav"),
                doctor_id=doc.id,
                hospital_id=hospital_id,
                consultation_types=payload.consultationTypes,
                current_status=payload.currentStatus,
            )
        )

    db.commit()
    db.refresh(hosp)
    return {"hospital": hydrate_hospital(db, hosp)}
