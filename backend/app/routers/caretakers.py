"""Home Caretaker directory, family-aware bookings, workflow, and caretaker portal."""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, get_current_user, require_roles
from app.db.session import get_db
from app.db.spatial import haversine_km
from app.models.domain import Notification
from app.models.ecosystem import Caretaker, CaretakerBooking, PaymentTransaction, ProviderReview
from app.services.patient_access import resolve_patient_access
from app.services.serializers import create_id, log_audit

router = APIRouter(prefix="/caretakers", tags=["Home Caretakers"])

CARETAKER_CATEGORIES = [
    "Elderly Caretakers",
    "General Patient Caretakers",
    "Bedridden Patient Care",
    "Post-Surgery Assistance",
    "Personal Care Attendants",
    "Disability Assistance",
    "Night-Shift Caretakers",
    "Full-Time Caretakers",
    "Part-Time Caretakers",
    "Long-Term Patient Care",
]


class CaretakerBookingCreate(BaseModel):
    caretakerId: str
    patientId: Optional[str] = None
    patientName: Optional[str] = None
    category: str
    arrangement: str = "Daily"  # Hourly | Daily | Night-Shift | Monthly
    bookingDate: str
    startTime: str
    durationLabel: str = "8 hours"
    serviceAddress: str = Field(min_length=4)
    careInstructions: Optional[str] = None
    paymentMethod: str = "Pay on Visit"


class CaretakerBookingReschedule(BaseModel):
    bookingDate: str
    startTime: str


class CaretakerFeedbackCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=500)


class CaretakerProfileUpdate(BaseModel):
    available: Optional[bool] = None
    serviceArea: Optional[str] = None
    categories: Optional[list[str]] = None
    hourlyRate: Optional[float] = Field(default=None, ge=0)
    dailyRate: Optional[float] = Field(default=None, ge=0)
    nightShiftRate: Optional[float] = Field(default=None, ge=0)
    monthlyRate: Optional[float] = Field(default=None, ge=0)


def _caretaker_out(c: Caretaker, lat: Optional[float] = None, lng: Optional[float] = None) -> dict:
    dist_km = haversine_km(lat, lng, c.latitude, c.longitude) if lat is not None and lng is not None else None
    return {
        "id": c.id,
        "fullName": c.full_name,
        "photoUri": c.photo_uri,
        "categories": c.categories or [],
        "qualifications": c.qualifications,
        "experienceYears": c.experience_years,
        "languages": c.languages or ["English"],
        "city": c.city,
        "serviceArea": c.service_area,
        "distanceKm": dist_km,
        "pricing": {
            "hourly": c.hourly_rate,
            "daily": c.daily_rate,
            "nightShift": c.night_shift_rate,
            "monthly": c.monthly_rate,
        },
        "identityVerified": bool(c.identity_verified),
        "backgroundVerified": bool(c.background_verified),
        "verificationStatus": c.verification_status,
        "isClinical": False,
        "scopeNote": "Non-clinical personal care and daily living assistance only; medical procedures require a licensed nurse or clinician.",
        "available": bool(c.available),
        "rating": c.rating,
        "reviewCount": c.review_count,
    }


def _booking_out(b: CaretakerBooking, caretaker: Optional[Caretaker] = None) -> dict:
    return {
        "id": b.id,
        "bookingCode": b.booking_code,
        "caretakerId": b.caretaker_id,
        "caretakerName": caretaker.full_name if caretaker else None,
        "patientId": b.patient_id,
        "patientName": b.patient_name,
        "category": b.category,
        "arrangement": b.arrangement,
        "bookingDate": b.booking_date,
        "startTime": b.start_time,
        "durationLabel": b.duration_label,
        "serviceAddress": b.service_address,
        "careInstructions": b.care_instructions,
        "price": b.price,
        "status": b.status,
        "checkedInAt": b.checked_in_at.isoformat() if b.checked_in_at else None,
        "checkedOutAt": b.checked_out_at.isoformat() if b.checked_out_at else None,
        "feedbackRating": b.feedback_rating,
        "feedbackComment": b.feedback_comment,
        "createdAt": b.created_at.isoformat(),
    }


@router.get("/categories")
def list_caretaker_categories():
    return {"categories": CARETAKER_CATEGORIES}


@router.get("")
def search_caretakers(
    category: str = Query(default=""),
    q: str = Query(default=""),
    city: str = Query(default=""),
    lat: Optional[float] = Query(default=None),
    lng: Optional[float] = Query(default=None),
    availableOnly: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    rows = db.query(Caretaker).all()
    cat_low = category.strip().lower()
    q_low = q.strip().lower()
    city_low = city.strip().lower()

    out = []
    for c in rows:
        if availableOnly and not c.available:
            continue
        if cat_low and cat_low != "all":
            if not any(cat_low in item.lower() for item in (c.categories or [])):
                continue
        if city_low and city_low not in f"{c.city} {c.service_area}".lower():
            continue
        if q_low:
            hay = f"{c.full_name} {c.qualifications} {c.service_area} {' '.join(c.categories or [])}".lower()
            if q_low not in hay:
                continue
        out.append(_caretaker_out(c, lat, lng))

    if lat is not None and lng is not None:
        out.sort(key=lambda item: item["distanceKm"] if item["distanceKm"] is not None else 99999)
    return {"caretakers": out, "categories": CARETAKER_CATEGORIES}


@router.get("/bookings")
def list_caretaker_bookings(
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(CaretakerBooking)
    if user.role == UserRole.PATIENT:
        pid = user.linked_patient_id or user.sub
        query = query.filter(
            (CaretakerBooking.requester_user_id == user.sub) | (CaretakerBooking.patient_id == pid)
        )
    elif user.role == UserRole.CARETAKER and user.linked_caretaker_id:
        query = query.filter(CaretakerBooking.caretaker_id == user.linked_caretaker_id)
    else:
        raise HTTPException(403, "No caretaker booking scope")
    rows = query.order_by(CaretakerBooking.created_at.desc()).all()
    assigned = {
        c.id: c for c in db.query(Caretaker).filter(Caretaker.id.in_({b.caretaker_id for b in rows})).all()
    }
    return {"bookings": [_booking_out(b, assigned.get(b.caretaker_id)) for b in rows]}


@router.post("/bookings", status_code=status.HTTP_201_CREATED)
def create_caretaker_booking(
    payload: CaretakerBookingCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    c = db.get(Caretaker, payload.caretakerId)
    if (
        not c
        or not c.available
        or c.verification_status != "Verified"
        or not c.identity_verified
        or not c.background_verified
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Caretaker not found or currently unavailable."
        )

    target_patient_id = payload.patientId or user.linked_patient_id or user.sub
    resolve_patient_access(db, user, target_patient_id, "can_manage_appointments")

    rate_map = {
        "Hourly": c.hourly_rate,
        "Daily": c.daily_rate,
        "Night-Shift": c.night_shift_rate,
        "Monthly": c.monthly_rate,
    }
    price = float(rate_map.get(payload.arrangement, c.daily_rate))
    bid = create_id("cbk")
    code = f"CTK-{datetime.now(timezone.utc).strftime('%y%m')}-{bid[-4:].upper()}"

    booking = CaretakerBooking(
        id=bid,
        booking_code=code,
        caretaker_id=c.id,
        requester_user_id=user.sub,
        patient_id=target_patient_id,
        patient_name=(payload.patientName or user.full_name).strip(),
        category=payload.category.strip(),
        arrangement=payload.arrangement,
        booking_date=payload.bookingDate.strip(),
        start_time=payload.startTime.strip(),
        duration_label=payload.durationLabel.strip(),
        service_address=payload.serviceAddress.strip(),
        care_instructions=(payload.careInstructions or "").strip() or None,
        price=price,
        status="Requested",
    )
    db.add(booking)
    db.add(
        PaymentTransaction(
            id=create_id("pay"),
            booking_type="CARETAKER",
            booking_id=bid,
            patient_id=target_patient_id,
            amount=price,
            currency="INR",
            method=payload.paymentMethod,
            gateway_configured=False,
            status="Pending",
            invoice_number=f"INV-{code}",
        )
    )
    db.add(
        Notification(
            id=create_id("ntf"),
            user_id=user.sub,
            category="CARETAKER_BOOKING",
            title=f"Caretaker Request Sent: {c.full_name}",
            body=f"{payload.category} ({payload.arrangement}) for {booking.booking_date} ({code}).",
            related_id=bid,
        )
    )
    if c.user_id:
        db.add(
            Notification(
                id=create_id("ntf"),
                user_id=c.user_id,
                category="CARETAKER_REQUEST",
                title="New Home Care Request",
                body=f"{booking.patient_name} requested {payload.category} on {booking.booking_date}.",
                related_id=bid,
            )
        )
    log_audit(db, "caretaker_booking", bid, user.sub, user.role.value, "CARETAKER_BOOKING_CREATED", {})
    db.commit()
    db.refresh(booking)
    return {"booking": _booking_out(booking, c)}


@router.post("/bookings/{booking_id}/feedback")
def submit_caretaker_feedback(
    booking_id: str,
    payload: CaretakerFeedbackCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    booking = db.get(CaretakerBooking, booking_id, with_for_update=True)
    if not booking or booking.requester_user_id != user.sub:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
    if booking.status != "Completed" or booking.feedback_rating is not None:
        raise HTTPException(409, "Feedback requires a completed, unrated booking")
    c = db.get(Caretaker, booking.caretaker_id, with_for_update=True)
    booking.feedback_rating = payload.rating
    booking.feedback_comment = payload.comment.strip()
    if c:
        db.add(
            ProviderReview(
                id=create_id("rev"),
                entity_type="CARETAKER",
                entity_id=c.id,
                patient_id=booking.patient_id,
                patient_name=user.full_name,
                rating=payload.rating,
                comment=payload.comment.strip(),
            )
        )
        total = c.review_count + 1
        c.rating = round(((c.rating * c.review_count) + payload.rating) / total, 2)
        c.review_count = total
    db.commit()
    return {"booking": _booking_out(booking, c)}


@router.post("/bookings/{booking_id}/{action}")
def transition_caretaker_booking(
    booking_id: str,
    action: str,
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    booking = db.get(CaretakerBooking, booking_id, with_for_update=True)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caretaker booking not found.")
    c = db.get(Caretaker, booking.caretaker_id)
    now = datetime.now(timezone.utc)

    if action == "cancel":
        if user.role != UserRole.PATIENT or booking.requester_user_id != user.sub:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden for this booking.")
        if booking.status not in {"Requested", "Accepted"}:
            raise HTTPException(409, "Booking cannot be cancelled")
        booking.status = "Cancelled"
    elif action in {"accept", "decline", "check-in", "check-out"}:
        if user.role != UserRole.CARETAKER or (
            user.linked_caretaker_id and user.linked_caretaker_id != booking.caretaker_id
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the assigned caretaker may perform this action.",
            )
        required = {
            "accept": "Requested",
            "decline": "Requested",
            "check-in": "Accepted",
            "check-out": "CheckedIn",
        }
        if booking.status != required[action]:
            raise HTTPException(409, "Invalid caretaker transition")
        if action == "accept":
            booking.status = "Accepted"
        elif action == "decline":
            booking.status = "Declined"
        elif action == "check-in":
            booking.status = "CheckedIn"
            booking.checked_in_at = now
        elif action == "check-out":
            booking.status = "Completed"
            booking.checked_out_at = now
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported booking action.")

    db.add(
        Notification(
            id=create_id("ntf"),
            user_id=booking.requester_user_id,
            category="CARETAKER_BOOKING",
            title=f"Caretaker Booking {booking.status}",
            body=f"{c.full_name if c else 'Caretaker'} booking {booking.booking_code} is now {booking.status}.",
            related_id=booking.id,
        )
    )
    db.commit()
    db.refresh(booking)
    return {"booking": _booking_out(booking, c)}


@router.patch("/bookings/{booking_id}/reschedule")
def reschedule_caretaker_booking(
    booking_id: str,
    payload: CaretakerBookingReschedule,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    booking = db.get(CaretakerBooking, booking_id, with_for_update=True)
    if not booking or booking.requester_user_id != user.sub:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
    if booking.status not in {"Requested", "Accepted"}:
        raise HTTPException(409, "Booking cannot be rescheduled")
    booking.booking_date = payload.bookingDate.strip()
    booking.start_time = payload.startTime.strip()
    db.commit()
    db.refresh(booking)
    return {"booking": _booking_out(booking, db.get(Caretaker, booking.caretaker_id))}


@router.get("/portal/me")
def caretaker_portal_me(
    user: AuthPrincipal = Depends(require_roles(UserRole.CARETAKER)),
    db: Session = Depends(get_db),
):
    c = db.get(Caretaker, user.linked_caretaker_id) if user.linked_caretaker_id else None
    if not c:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caretaker profile not linked.")
    bookings = (
        db.query(CaretakerBooking)
        .filter(CaretakerBooking.caretaker_id == c.id)
        .order_by(CaretakerBooking.created_at.desc())
        .all()
    )
    earnings = sum(b.price for b in bookings if b.status == "Completed")
    return {
        "profile": _caretaker_out(c),
        "bookings": [_booking_out(b, c) for b in bookings],
        "totalEarnings": earnings,
    }


@router.put("/portal/me")
def update_caretaker_portal(
    payload: CaretakerProfileUpdate,
    user: AuthPrincipal = Depends(require_roles(UserRole.CARETAKER)),
    db: Session = Depends(get_db),
):
    c = db.get(Caretaker, user.linked_caretaker_id) if user.linked_caretaker_id else None
    if not c:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Caretaker profile not linked.")
    if payload.available is not None:
        c.available = payload.available
    if payload.serviceArea is not None:
        c.service_area = payload.serviceArea.strip()
    if payload.categories is not None:
        c.categories = payload.categories
    if payload.hourlyRate is not None:
        c.hourly_rate = payload.hourlyRate
    if payload.dailyRate is not None:
        c.daily_rate = payload.dailyRate
    if payload.nightShiftRate is not None:
        c.night_shift_rate = payload.nightShiftRate
    if payload.monthlyRate is not None:
        c.monthly_rate = payload.monthlyRate
    db.commit()
    db.refresh(c)
    return {"profile": _caretaker_out(c)}
