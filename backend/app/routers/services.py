"""Healthcare services directory (14 categories), bookings, and provider reviews."""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.dependencies import PROVIDER_ROLES, AuthPrincipal, UserRole, get_current_user, require_roles
from app.db.session import get_db
from app.db.spatial import haversine_km
from app.models.domain import Notification
from app.models.ecosystem import (
    HealthcareService,
    PaymentTransaction,
    ProviderReview,
    ServiceBooking,
    ServiceProvider,
)
from app.services.patient_access import resolve_patient_access
from app.services.serializers import create_id, log_audit

router = APIRouter(prefix="/services", tags=["Healthcare Services"])

SERVICE_CATEGORIES = [
    "IV Therapy",
    "Ambulance Services",
    "Blood Availability",
    "Home Caretaker",
    "Home Nursing",
    "Physiotherapy",
    "Laboratory & Diagnostics",
    "Pharmacy & Medicine Delivery",
    "Doctor Consultations & Home Visits",
    "Elderly Patient Care",
    "Medical Equipment Rental",
    "Mental Health",
    "Dental Care",
    "Eye Care",
]


class ServiceBookingCreate(BaseModel):
    serviceId: str
    patientId: Optional[str] = None
    patientName: Optional[str] = None
    familyMemberId: Optional[str] = None
    scheduledDate: str = Field(min_length=4, max_length=24)
    scheduledTime: str = Field(min_length=3, max_length=24)
    durationLabel: Optional[str] = "1 session"
    serviceAddress: str = ""
    prescriptionReference: Optional[str] = None
    clinicalNotes: Optional[str] = None
    paymentMethod: str = "Pay on Visit"


class ServiceReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=500)


def _service_out(
    srv: HealthcareService, prov: Optional[ServiceProvider], lat: Optional[float], lng: Optional[float]
) -> dict:
    dist_km = (
        haversine_km(lat, lng, prov.latitude, prov.longitude)
        if prov and lat is not None and lng is not None
        else None
    )
    return {
        "id": srv.id,
        "providerId": srv.provider_id,
        "category": srv.category,
        "name": srv.name,
        "description": srv.description,
        "price": srv.price,
        "pricingUnit": srv.pricing_unit,
        "requiresPrescription": bool(srv.requires_prescription),
        "homeVisitSupported": bool(srv.home_visit_supported),
        "available": bool(srv.available),
        "rating": srv.rating,
        "reviewCount": srv.review_count,
        "provider": {
            "id": prov.id,
            "displayName": prov.display_name,
            "organizationName": prov.organization_name,
            "providerType": prov.provider_type,
            "qualifications": prov.qualifications,
            "verificationStatus": prov.verification_status,
            "phone": prov.phone,
            "city": prov.city,
            "area": prov.area,
            "address": prov.address,
            "operatingHours": prov.operating_hours,
            "coordinates": {"latitude": prov.latitude, "longitude": prov.longitude},
            "distanceKm": dist_km,
        }
        if prov
        else None,
    }


def _booking_out(
    b: ServiceBooking, srv: Optional[HealthcareService] = None, prov: Optional[ServiceProvider] = None
) -> dict:
    return {
        "id": b.id,
        "bookingCode": b.booking_code,
        "serviceId": b.service_id,
        "serviceName": srv.name if srv else b.category,
        "providerId": b.provider_id,
        "providerName": prov.display_name if prov else None,
        "patientId": b.patient_id,
        "patientName": b.patient_name,
        "familyMemberId": b.family_member_id,
        "category": b.category,
        "scheduledDate": b.scheduled_date,
        "scheduledTime": b.scheduled_time,
        "durationLabel": b.duration_label,
        "serviceAddress": b.service_address,
        "prescriptionReference": b.prescription_reference,
        "clinicalNotes": b.clinical_notes,
        "amount": b.amount,
        "paymentStatus": b.payment_status,
        "status": b.status,
        "createdAt": b.created_at.isoformat(),
    }


@router.get("/booking-categories")
def list_service_categories():
    return {"categories": SERVICE_CATEGORIES}


@router.get("")
def list_services(
    category: str = Query(default=""),
    q: str = Query(default=""),
    city: str = Query(default=""),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
    db: Session = Depends(get_db),
):
    rows = db.query(HealthcareService).filter(HealthcareService.available.is_(True)).all()
    q_low = q.strip().lower()
    cat_low = category.strip().lower()
    city_low = city.strip().lower()

    results = []
    providers = {
        p.id: p
        for p in db.query(ServiceProvider).filter(ServiceProvider.id.in_({s.provider_id for s in rows})).all()
    }
    for srv in rows:
        prov = providers.get(srv.provider_id)
        if not prov or not prov.available or prov.verification_status != "Verified":
            continue
        if cat_low and cat_low != "all" and cat_low not in srv.category.lower():
            continue
        if city_low and prov and city_low not in f"{prov.city} {prov.area or ''} {prov.address}".lower():
            continue
        if q_low:
            hay = f"{srv.name} {srv.category} {srv.description} {prov.display_name if prov else ''} {prov.organization_name or '' if prov else ''}".lower()
            if q_low not in hay:
                continue
        results.append(_service_out(srv, prov, lat, lng))

    if lat is not None and lng is not None:
        results.sort(
            key=lambda x: (
                x["provider"]["distanceKm"]
                if x.get("provider") and x["provider"]["distanceKm"] is not None
                else 99999
            )
        )
    return {"services": results, "categories": SERVICE_CATEGORIES}


@router.get("/bookings")
def list_my_service_bookings(
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(ServiceBooking)
    if user.role == UserRole.PATIENT:
        pid = user.linked_patient_id or user.sub
        query = query.filter(ServiceBooking.patient_id == pid)
    elif user.role in PROVIDER_ROLES and user.linked_provider_id:
        query = query.filter(ServiceBooking.provider_id == user.linked_provider_id)
    else:
        raise HTTPException(403, "No service booking scope")
    rows = query.order_by(ServiceBooking.created_at.desc()).all()
    services = {
        s.id: s
        for s in db.query(HealthcareService)
        .filter(HealthcareService.id.in_({b.service_id for b in rows}))
        .all()
    }
    providers = {
        p.id: p
        for p in db.query(ServiceProvider).filter(ServiceProvider.id.in_({b.provider_id for b in rows})).all()
    }
    return {
        "bookings": [_booking_out(b, services.get(b.service_id), providers.get(b.provider_id)) for b in rows]
    }


@router.post("/bookings", status_code=status.HTTP_201_CREATED)
def create_service_booking(
    payload: ServiceBookingCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    srv = db.get(HealthcareService, payload.serviceId)
    if not srv or not srv.available:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service not found or unavailable.")
    prov = db.get(ServiceProvider, srv.provider_id)
    if not prov or not prov.available or prov.verification_status != "Verified":
        raise HTTPException(409, "Provider unavailable")
    if srv.requires_prescription and not (payload.prescriptionReference or "").strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A valid prescription reference is required for this clinical service.",
        )

    target_patient_id = payload.patientId or user.linked_patient_id or user.sub
    resolve_patient_access(db, user, target_patient_id, "can_manage_appointments")

    bid = create_id("sbk")
    code = f"SVC-{datetime.now(timezone.utc).strftime('%y%m')}-{bid[-4:].upper()}"
    booking = ServiceBooking(
        id=bid,
        booking_code=code,
        service_id=srv.id,
        provider_id=srv.provider_id,
        patient_id=target_patient_id,
        patient_name=(payload.patientName or user.full_name).strip(),
        family_member_id=payload.familyMemberId,
        category=srv.category,
        scheduled_date=payload.scheduledDate.strip(),
        scheduled_time=payload.scheduledTime.strip(),
        duration_label=payload.durationLabel,
        service_address=payload.serviceAddress.strip(),
        prescription_reference=(payload.prescriptionReference or "").strip() or None,
        clinical_notes=(payload.clinicalNotes or "").strip() or None,
        amount=float(srv.price),
        payment_status="Pending",
        status="Requested",
    )
    db.add(booking)
    db.add(
        PaymentTransaction(
            id=create_id("pay"),
            booking_type="SERVICE",
            booking_id=bid,
            patient_id=target_patient_id,
            amount=float(srv.price),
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
            category="SERVICE_BOOKING",
            title=f"Booking Requested: {srv.name}",
            body=f"{srv.category} scheduled for {booking.scheduled_date} at {booking.scheduled_time} ({code}).",
            related_id=bid,
        )
    )
    if prov and prov.user_id:
        db.add(
            Notification(
                id=create_id("ntf"),
                user_id=prov.user_id,
                category="PROVIDER_BOOKING",
                title=f"New Service Request: {srv.name}",
                body=f"Patient {booking.patient_name} requested {booking.scheduled_date} at {booking.scheduled_time}.",
                related_id=bid,
            )
        )
    log_audit(
        db,
        "service_booking",
        bid,
        user.sub,
        user.role.value,
        "SERVICE_BOOKING_CREATED",
        {"category": srv.category},
    )
    db.commit()
    db.refresh(booking)
    return {"booking": _booking_out(booking, srv, prov)}


@router.post("/bookings/{booking_id}/cancel")
def cancel_service_booking(
    booking_id: str,
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    booking = db.get(ServiceBooking, booking_id, with_for_update=True)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
    pid = user.linked_patient_id or user.sub
    if user.role != UserRole.PATIENT or booking.patient_id != pid:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden for this booking.")
    if booking.status not in {"Requested", "Confirmed"}:
        raise HTTPException(409, "Booking cannot be cancelled")
    booking.status = "Cancelled"
    log_audit(db, "service_booking", booking_id, user.sub, user.role.value, "SERVICE_BOOKING_CANCELLED", {})
    db.commit()
    return {"booking": _booking_out(booking)}


@router.post("/{service_id}/reviews", status_code=status.HTTP_201_CREATED)
def add_service_review(
    service_id: str,
    payload: ServiceReviewCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    srv = db.get(HealthcareService, service_id)
    if not srv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service not found.")
    review = ProviderReview(
        id=create_id("rev"),
        entity_type="SERVICE",
        entity_id=service_id,
        patient_id=user.linked_patient_id or user.sub,
        patient_name=user.full_name,
        rating=payload.rating,
        comment=payload.comment.strip(),
    )
    db.add(review)
    total = srv.review_count + 1
    srv.rating = round(((srv.rating * srv.review_count) + payload.rating) / total, 2)
    srv.review_count = total
    db.commit()
    return {"id": review.id, "rating": srv.rating, "reviewCount": srv.review_count}
