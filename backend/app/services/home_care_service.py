"""Business logic for Verified Home Caretakers, Nursing, Physio & Hospital Companions."""
import json
import secrets
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal
from app.models.domain import Notification
from app.models.home_care import CareProvider, CareShiftLog, HomeCareBooking
from app.schemas.home_care import (
    CareShiftLogCreateRequest,
    HomeCareBookingCreateRequest,
    ReplacementRequestIn,
)
from app.services.serializers import create_id, log_audit

NON_CLINICAL_SCOPE_NOTE = (
    "Non-clinical daily living & mobility support (does not administer IV/injections or prescribe)."
)

SEEDED_PROVIDERS: tuple[dict[str, Any], ...] = (
    {
        "id": "cp_lakshmi_ct",
        "full_name": "Lakshmi Devi M.",
        "category": "elderly_caretaker",
        "clinical_tier": "non_clinical",
        "qualification": "Certified Geriatric Attendant • 6 yrs Eldercare",
        "agency_name": "SevaCare Verified Home Health",
        "gov_id_verified": True,
        "background_check_status": "verified",
        "experience_years": 6,
        "languages_json": json.dumps(["Telugu", "Hindi", "English"]),
        "specializations_json": json.dumps(["Dementia Support", "Mobility & Fall Prevention", "Meal & Medication Reminders"]),
        "service_areas_json": json.dumps(["Jubilee Hills", "Banjara Hills", "Madhapur", "Kondapur"]),
        "hourly_rate_inr": 260.0,
        "shift_rate_inr": 1150.0,
        "monthly_rate_inr": 24500.0,
        "rating": 4.9,
        "reviews_count": 118,
        "replacement_policy": "Guaranteed replacement within 4 hours",
        "gender": "female",
        "is_available_today": True,
    },
    {
        "id": "cp_suresh_ct",
        "full_name": "Suresh Babu K.",
        "category": "elderly_caretaker",
        "clinical_tier": "non_clinical",
        "qualification": "Trained Elder Support Attendant • 5 yrs",
        "agency_name": "SevaCare Verified Home Health",
        "gov_id_verified": True,
        "background_check_status": "verified",
        "experience_years": 5,
        "languages_json": json.dumps(["Telugu", "Hindi"]),
        "specializations_json": json.dumps(["Male Senior Assistance", "Transfer & Walking Aid", "Night Monitoring"]),
        "service_areas_json": json.dumps(["Secunderabad", "Begumpet", "Ameerpet", "Banjara Hills"]),
        "hourly_rate_inr": 240.0,
        "shift_rate_inr": 1050.0,
        "monthly_rate_inr": 22500.0,
        "rating": 4.7,
        "reviews_count": 86,
        "replacement_policy": "Guaranteed replacement within 4 hours",
        "gender": "male",
        "is_available_today": True,
    },
    {
        "id": "cp_anitha_hc",
        "full_name": "Anitha Rao P.",
        "category": "hospital_companion",
        "clinical_tier": "non_clinical",
        "qualification": "Patient Escort & OPD Companion • 4 yrs",
        "agency_name": "Aarogya Companion Network",
        "gov_id_verified": True,
        "background_check_status": "verified",
        "experience_years": 4,
        "languages_json": json.dumps(["Telugu", "English", "Hindi"]),
        "specializations_json": json.dumps(["Wheelchair Escort", "OPD Queue & Billing Support", "Lab Report Pickup"]),
        "service_areas_json": json.dumps(["Jubilee Hills", "Banjara Hills", "Somajiguda", "Gachibowli"]),
        "hourly_rate_inr": 300.0,
        "shift_rate_inr": 950.0,
        "monthly_rate_inr": None,
        "rating": 4.9,
        "reviews_count": 142,
        "replacement_policy": "Free backup companion if delayed >20 min",
        "gender": "female",
        "is_available_today": True,
    },
    {
        "id": "cp_ramesh_hc",
        "full_name": "Ramesh Goud T.",
        "category": "hospital_companion",
        "clinical_tier": "non_clinical",
        "qualification": "Hospital Escort & Discharge Assistant • 5 yrs",
        "agency_name": "Aarogya Companion Network",
        "gov_id_verified": True,
        "background_check_status": "verified",
        "experience_years": 5,
        "languages_json": json.dumps(["Telugu", "Hindi", "Tamil"]),
        "specializations_json": json.dumps(["Senior Hospital Check-in", "Pharmacy & Lab Pickup", "Discharge Escort"]),
        "service_areas_json": json.dumps(["Secunderabad", "Madhapur", "Kondapur", "Hitech City"]),
        "hourly_rate_inr": 280.0,
        "shift_rate_inr": 890.0,
        "monthly_rate_inr": None,
        "rating": 4.8,
        "reviews_count": 94,
        "replacement_policy": "Free backup companion if delayed >20 min",
        "gender": "male",
        "is_available_today": True,
    },
    {
        "id": "cp_kavitha_rn",
        "full_name": "Kavitha Nair, GNM",
        "category": "home_nurse",
        "clinical_tier": "clinical",
        "qualification": "GNM Registered Nurse • 7 yrs ICU/Home Care",
        "agency_name": "Praana Nursing & Clinical Care",
        "gov_id_verified": True,
        "background_check_status": "verified",
        "experience_years": 7,
        "languages_json": json.dumps(["English", "Hindi", "Telugu"]),
        "specializations_json": json.dumps(["IV & Injections", "Vitals & Catheter Care", "Chronic Wound Dressing"]),
        "service_areas_json": json.dumps(["Jubilee Hills", "Banjara Hills", "Gachibowli", "Madhapur"]),
        "hourly_rate_inr": 480.0,
        "shift_rate_inr": 2200.0,
        "monthly_rate_inr": 48000.0,
        "rating": 4.9,
        "reviews_count": 164,
        "replacement_policy": "Licensed RN replacement within 4 hours",
        "gender": "female",
        "is_available_today": True,
    },
    {
        "id": "cp_deepak_pt",
        "full_name": "Dr. Deepak Reddy, MPT",
        "category": "physiotherapist",
        "clinical_tier": "clinical",
        "qualification": "MPT Neuro & Ortho Rehab • 8 yrs",
        "agency_name": "MotionWell Home Rehab",
        "gov_id_verified": True,
        "background_check_status": "verified",
        "experience_years": 8,
        "languages_json": json.dumps(["Telugu", "English", "Hindi"]),
        "specializations_json": json.dumps(["Post-Knee Replacement", "Stroke Gait Rehab", "Back & Neck Pain"]),
        "service_areas_json": json.dumps(["Banjara Hills", "Jubilee Hills", "Kondapur", "Gachibowli"]),
        "hourly_rate_inr": 750.0,
        "shift_rate_inr": 3400.0,
        "monthly_rate_inr": None,
        "rating": 4.9,
        "reviews_count": 131,
        "replacement_policy": "Reschedule free or assign peer MPT",
        "gender": "male",
        "is_available_today": True,
    },
    {
        "id": "cp_swapna_ps",
        "full_name": "Swapna Kulkarni, B.Sc N",
        "category": "post_surgery_care",
        "clinical_tier": "clinical",
        "qualification": "B.Sc Nursing • 6 yrs Post-Op Recovery",
        "agency_name": "Praana Nursing & Clinical Care",
        "gov_id_verified": True,
        "background_check_status": "verified",
        "experience_years": 6,
        "languages_json": json.dumps(["Hindi", "English", "Telugu"]),
        "specializations_json": json.dumps(["Cardiac Post-Op", "Suture & Dressing Care", "Pain & Vitals Tracking"]),
        "service_areas_json": json.dumps(["Jubilee Hills", "Madhapur", "Hitech City", "Somajiguda"]),
        "hourly_rate_inr": 520.0,
        "shift_rate_inr": 2450.0,
        "monthly_rate_inr": 52000.0,
        "rating": 4.8,
        "reviews_count": 79,
        "replacement_policy": "Guaranteed RN replacement within 4 hours",
        "gender": "female",
        "is_available_today": True,
    },
    {
        "id": "cp_meena_pt",
        "full_name": "Dr. Meenakshi S., BPT",
        "category": "physiotherapist",
        "clinical_tier": "clinical",
        "qualification": "BPT Geriatric Mobility Specialist • 5 yrs",
        "agency_name": "MotionWell Home Rehab",
        "gov_id_verified": True,
        "background_check_status": "verified",
        "experience_years": 5,
        "languages_json": json.dumps(["Tamil", "English", "Telugu"]),
        "specializations_json": json.dumps(["Balance & Fall Prevention", "Frozen Shoulder", "Postnatal Rehab"]),
        "service_areas_json": json.dumps(["Secunderabad", "Begumpet", "Gachibowli", "Kondapur"]),
        "hourly_rate_inr": 650.0,
        "shift_rate_inr": 2950.0,
        "monthly_rate_inr": None,
        "rating": 4.8,
        "reviews_count": 72,
        "replacement_policy": "Reschedule free or assign peer BPT",
        "gender": "female",
        "is_available_today": True,
    },
)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_providers_seeded(db: Session) -> None:
    if db.query(CareProvider.id).first():
        return
    for row in SEEDED_PROVIDERS:
        db.add(CareProvider(**row))
    db.flush()


def _parse_json_list(raw: Optional[str]) -> list[str]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        return [str(x) for x in data] if isinstance(data, list) else []
    except Exception:
        return []


def _provider_out(p: CareProvider) -> dict[str, Any]:
    return {
        "id": p.id,
        "fullName": p.full_name,
        "category": p.category,
        "clinicalTier": p.clinical_tier,
        "scopeNotice": (
            NON_CLINICAL_SCOPE_NOTE
            if p.clinical_tier == "non_clinical"
            else "Licensed clinical home healthcare professional."
        ),
        "qualification": p.qualification,
        "agencyName": p.agency_name,
        "govIdVerified": bool(p.gov_id_verified),
        "backgroundCheckStatus": p.background_check_status,
        "experienceYears": p.experience_years,
        "languages": _parse_json_list(p.languages_json),
        "specializations": _parse_json_list(p.specializations_json),
        "serviceAreas": _parse_json_list(p.service_areas_json),
        "hourlyRateInr": round(p.hourly_rate_inr, 2),
        "shiftRateInr": round(p.shift_rate_inr, 2),
        "monthlyRateInr": round(p.monthly_rate_inr, 2) if p.monthly_rate_inr is not None else None,
        "rating": p.rating,
        "reviewsCount": p.reviews_count,
        "replacementPolicy": p.replacement_policy,
        "gender": p.gender,
        "isAvailableToday": bool(p.is_available_today),
    }


def _log_out(log: CareShiftLog) -> dict[str, Any]:
    return {
        "id": log.id,
        "bookingId": log.booking_id,
        "eventType": log.event_type,
        "title": log.title,
        "detail": log.detail or "",
        "statusBadge": log.status_badge,
        "loggedBy": log.logged_by,
        "loggedAt": log.logged_at.isoformat() if log.logged_at else None,
    }


def _booking_out(b: HomeCareBooking, db: Optional[Session] = None) -> dict[str, Any]:
    logs = sorted(b.care_logs or [], key=lambda entry: entry.logged_at or utcnow())
    provider_meta = None
    if db is not None:
        prov = db.query(CareProvider).filter(CareProvider.id == b.provider_id).first()
        if prov:
            provider_meta = {
                "agencyName": prov.agency_name,
                "qualification": prov.qualification,
                "govIdVerified": bool(prov.gov_id_verified),
                "backgroundCheckStatus": prov.background_check_status,
                "replacementPolicy": prov.replacement_policy,
                "languages": _parse_json_list(prov.languages_json),
            }
    return {
        "id": b.id,
        "bookingCode": b.booking_code,
        "userId": b.user_id,
        "familyMemberId": b.family_member_id,
        "patientName": b.patient_name,
        "linkedAppointmentId": b.linked_appointment_id,
        "providerId": b.provider_id,
        "providerName": b.provider_name,
        "category": b.category,
        "clinicalTier": b.clinical_tier,
        "scopeNotice": (
            NON_CLINICAL_SCOPE_NOTE
            if b.clinical_tier == "non_clinical"
            else "Licensed clinical home healthcare professional."
        ),
        "providerMeta": provider_meta,
        "bookingMode": b.booking_mode,
        "scheduledDate": b.scheduled_date,
        "startTime": b.start_time,
        "durationLabel": b.duration_label,
        "serviceAddress": b.service_address,
        "hospitalName": b.hospital_name,
        "careInstructions": b.care_instructions or "",
        "consentFamilyUpdates": bool(b.consent_family_updates),
        "arrivalOtp": b.arrival_otp,
        "status": b.status,
        "totalInr": round(b.total_inr, 2),
        "createdAt": b.created_at.isoformat() if b.created_at else None,
        "updatedAt": b.updated_at.isoformat() if b.updated_at else None,
        "checkedInAt": b.checked_in_at.isoformat() if b.checked_in_at else None,
        "checkedOutAt": b.checked_out_at.isoformat() if b.checked_out_at else None,
        "latestLog": _log_out(logs[-1]) if logs else None,
        "careLogs": [_log_out(entry) for entry in logs],
    }


def list_providers(
    db: Session,
    category: Optional[str] = None,
    language: Optional[str] = None,
    gender: Optional[str] = None,
    area: Optional[str] = None,
    query: Optional[str] = None,
) -> dict[str, Any]:
    ensure_providers_seeded(db)
    db.commit()
    rows = db.query(CareProvider).all()

    filtered = []
    for p in rows:
        if category and category != "all" and p.category != category:
            continue
        if gender and gender not in ("all", "any") and p.gender.lower() != gender.lower():
            continue
        langs = [x.lower() for x in _parse_json_list(p.languages_json)]
        if language and language.lower() not in ("all", "any") and language.lower() not in langs:
            continue
        areas = [x.lower() for x in _parse_json_list(p.service_areas_json)]
        if area and area.strip() and not any(area.strip().lower() in a for a in areas):
            continue
        if query and query.strip():
            term = query.strip().lower()
            haystack = " ".join(
                [p.full_name, p.qualification, p.agency_name, p.category, p.specializations_json]
            ).lower()
            if term not in haystack:
                continue
        filtered.append(p)

    filtered.sort(key=lambda x: (-x.rating, x.shift_rate_inr))
    return {"providers": [_provider_out(p) for p in filtered]}


def _compute_booking_total_and_duration(
    provider: CareProvider, mode: str, hours_count: int
) -> tuple[float, str]:
    if mode == "hourly":
        hrs = max(1, min(12, int(hours_count or 2)))
        return round(provider.hourly_rate_inr * hrs, 2), f"{hrs} Hour{'s' if hrs > 1 else ''}"
    if mode == "per_trip":
        return round(provider.shift_rate_inr, 2), "Full Hospital Visit (up to 6h)"
    if mode == "package_5":
        return round(provider.hourly_rate_inr * 5 * 0.9, 2), "5-Session Care Package"
    return round(provider.shift_rate_inr, 2), "12-Hour Shift"


def create_booking(
    db: Session,
    user: AuthPrincipal,
    payload: HomeCareBookingCreateRequest,
) -> dict[str, Any]:
    ensure_providers_seeded(db)
    provider = db.query(CareProvider).filter(CareProvider.id == payload.providerId).first()
    if not provider:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected care provider not found.",
        )

    total_inr, duration_label = _compute_booking_total_and_duration(
        provider, payload.bookingMode, payload.hoursCount or 2
    )
    booking_id = create_id("hc")
    code = f"HM-HC-{1000 + secrets.randbelow(9000)}"
    while db.query(HomeCareBooking.id).filter(HomeCareBooking.booking_code == code).first():
        code = f"HM-HC-{1000 + secrets.randbelow(9000)}"
    arrival_otp = f"{1000 + secrets.randbelow(9000)}"
    now = utcnow()

    booking = HomeCareBooking(
        id=booking_id,
        booking_code=code,
        user_id=user.sub,
        family_member_id=payload.familyMemberId,
        patient_name=payload.patientName.strip(),
        linked_appointment_id=payload.linkedAppointmentId,
        provider_id=provider.id,
        provider_name=provider.full_name,
        category=provider.category,
        clinical_tier=provider.clinical_tier,
        booking_mode=payload.bookingMode,
        scheduled_date=payload.scheduledDate.strip(),
        start_time=payload.startTime.strip(),
        duration_label=duration_label,
        service_address=payload.serviceAddress.strip(),
        hospital_name=payload.hospitalName.strip() if payload.hospitalName else None,
        care_instructions=payload.careInstructions.strip() if payload.careInstructions else None,
        consent_family_updates=bool(payload.consentFamilyUpdates),
        arrival_otp=arrival_otp,
        status="confirmed",
        total_inr=total_inr,
        created_at=now,
        updated_at=now,
    )
    booking.care_logs = [
        CareShiftLog(
            id=create_id("hclog"),
            booking_id=booking_id,
            event_type="note",
            title="Booking confirmed — Verified professional assigned",
            detail=(
                f"{provider.full_name} ({provider.agency_name}). "
                f"Share Arrival Safety OTP {arrival_otp} on arrival."
            ),
            status_badge="info",
            logged_by="HealthMate Dispatch",
            logged_at=now,
        )
    ]
    db.add(booking)

    db.add(
        Notification(
            id=create_id("notif"),
            user_id=user.sub,
            category="HOME_CARE",
            title=f"Care Booking {code} Confirmed",
            body=f"{provider.full_name} assigned for {booking.patient_name} on {booking.scheduled_date} at {booking.start_time}.",
            related_id=booking.id,
            is_read=False,
        )
    )
    log_audit(
        db,
        "home_care_booking",
        booking.id,
        user.sub,
        user.role,
        "HOME_CARE_BOOKING_CREATED",
        {"bookingCode": code, "providerId": provider.id, "totalInr": total_inr},
    )
    db.commit()
    db.refresh(booking)
    return _booking_out(booking, db)


def _get_owned_booking(db: Session, user: AuthPrincipal, booking_id: str) -> HomeCareBooking:
    booking = db.query(HomeCareBooking).filter(HomeCareBooking.id == booking_id).first()
    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Home care booking not found.",
        )
    if booking.user_id != user.sub:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access this home care booking.",
        )
    return booking


def list_bookings(
    db: Session,
    user: AuthPrincipal,
    status_filter: Optional[str] = "all",
) -> dict[str, Any]:
    q = db.query(HomeCareBooking).filter(HomeCareBooking.user_id == user.sub)
    if status_filter == "active":
        q = q.filter(HomeCareBooking.status.notin_(("completed", "cancelled")))
    rows = q.order_by(HomeCareBooking.created_at.desc()).all()
    return {"bookings": [_booking_out(row, db) for row in rows]}


def get_booking_detail(db: Session, user: AuthPrincipal, booking_id: str) -> dict[str, Any]:
    return _booking_out(_get_owned_booking(db, user, booking_id), db)


def append_shift_log(
    db: Session,
    user: AuthPrincipal,
    booking_id: str,
    payload: CareShiftLogCreateRequest,
) -> dict[str, Any]:
    booking = _get_owned_booking(db, user, booking_id)
    now = utcnow()

    if payload.transitionStatus:
        if booking.status == "cancelled":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cancelled bookings cannot be updated.",
            )
        if payload.transitionStatus == "in_progress":
            if payload.arrivalOtp is not None and payload.arrivalOtp.strip() != booking.arrival_otp:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                    detail="Invalid 4-digit Arrival Safety OTP.",
                )
            if booking.checked_in_at is None:
                booking.checked_in_at = now
        elif payload.transitionStatus == "completed":
            booking.checked_out_at = now
        booking.status = payload.transitionStatus
        booking.updated_at = now

    log_row = CareShiftLog(
        id=create_id("hclog"),
        booking_id=booking.id,
        event_type=payload.eventType,
        title=payload.title.strip(),
        detail=payload.detail.strip() if payload.detail else None,
        status_badge=payload.statusBadge,
        logged_by=booking.provider_name if payload.eventType != "note" else (user.full_name or "Family"),
        logged_at=now,
    )
    db.add(log_row)
    booking.updated_at = now
    db.commit()
    db.refresh(booking)
    return _booking_out(booking, db)


def request_replacement(
    db: Session,
    user: AuthPrincipal,
    booking_id: str,
    payload: ReplacementRequestIn,
) -> dict[str, Any]:
    booking = _get_owned_booking(db, user, booking_id)
    now = utcnow()
    booking.status = "replacement_requested"
    booking.updated_at = now
    db.add(
        CareShiftLog(
            id=create_id("hclog"),
            booking_id=booking.id,
            event_type="escalation",
            title=f"Safeguarding / Replacement Requested ({payload.urgency.title()})",
            detail=payload.reason.strip(),
            status_badge="attention",
            logged_by=user.full_name or "Family",
            logged_at=now,
        )
    )
    db.add(
        Notification(
            id=create_id("notif"),
            user_id=user.sub,
            category="HOME_CARE_SAFEGUARDING",
            title=f"Replacement Requested · {booking.booking_code}",
            body="Our safeguarding desk has received your request and is assigning a verified replacement.",
            related_id=booking.id,
            is_read=False,
        )
    )
    log_audit(
        db,
        "home_care_booking",
        booking.id,
        user.sub,
        user.role,
        "HOME_CARE_REPLACEMENT_REQUESTED",
        {"urgency": payload.urgency},
    )
    db.commit()
    db.refresh(booking)
    return _booking_out(booking, db)


def cancel_booking(db: Session, user: AuthPrincipal, booking_id: str) -> dict[str, Any]:
    booking = _get_owned_booking(db, user, booking_id)
    if booking.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Completed bookings cannot be cancelled.",
        )
    now = utcnow()
    booking.status = "cancelled"
    booking.updated_at = now
    db.add(
        CareShiftLog(
            id=create_id("hclog"),
            booking_id=booking.id,
            event_type="note",
            title="Booking cancelled by family",
            detail="No active visit scheduled.",
            status_badge="info",
            logged_by=user.full_name or "Family",
            logged_at=now,
        )
    )
    db.commit()
    db.refresh(booking)
    return _booking_out(booking, db)
