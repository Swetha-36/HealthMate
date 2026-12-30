"""Scheduled Ambulance Bookings, Provider Dashboards, and Role-Based Admin System."""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.dependencies import (
    ADMIN_ROLES,
    PROVIDER_ROLES,
    AuthPrincipal,
    UserRole,
    get_current_user,
    require_roles,
)
from app.db.session import get_db
from app.db.spatial import haversine_km
from app.models.domain import Ambulance, Appointment, Doctor, EmergencyRequest, Hospital, Notification, User
from app.models.ecosystem import (
    AdminAnnouncement,
    AmbulanceBooking,
    BloodBank,
    BloodDonor,
    BloodRequest,
    Caretaker,
    CaretakerBooking,
    HealthcareService,
    PaymentTransaction,
    ServiceBooking,
    ServiceProvider,
    UserComplaint,
)
from app.services.serializers import create_id, log_audit

router = APIRouter(tags=["Ambulance Bookings, Providers & Admin"])


class AmbulanceBookingCreate(BaseModel):
    ambulanceType: str = "Basic Life Support"
    ambulanceId: Optional[str] = None
    pickupAddress: str = Field(min_length=4)
    destinationAddress: str = Field(min_length=4)
    pickupLatitude: Optional[float] = Field(default=None, ge=-90, le=90)
    pickupLongitude: Optional[float] = Field(default=None, ge=-180, le=180)
    scheduledAt: str
    contactPhone: str = Field(min_length=5, max_length=40)
    notes: Optional[str] = None


class ProviderServiceCreate(BaseModel):
    category: str
    name: str = Field(min_length=2, max_length=191)
    description: str = Field(min_length=4)
    price: float = Field(ge=0)
    pricingUnit: str = "session"
    requiresPrescription: bool = False
    homeVisitSupported: bool = True


class AdminAnnouncementCreate(BaseModel):
    title: str = Field(min_length=2, max_length=191)
    body: str = Field(min_length=2)
    targetAudience: str = "ALL"


class AdminVerifyBody(BaseModel):
    verificationStatus: str  # Verified | Rejected | Pending
    note: Optional[str] = None


class AdminComplaintUpdate(BaseModel):
    status: str  # Open | InReview | Resolved | Closed
    resolutionNotes: Optional[str] = None


class AdminRefundRequest(BaseModel):
    reason: str = Field(min_length=2)


# ---------------- SCHEDULED & NEARBY AMBULANCE BOOKINGS ----------------


@router.get("/ambulance-bookings/search")
def search_nearby_ambulances(
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    category: str = Query(default=""),
    lat: Optional[float] = Query(default=None),
    lng: Optional[float] = Query(default=None),
    db: Session = Depends(get_db),
):
    rows = db.query(Ambulance).all()
    cat_low = category.strip().lower()
    out = []
    for a in rows:
        if cat_low and cat_low != "all" and cat_low not in a.category.lower():
            continue
        item: dict = {"id": a.id, "category": a.category, "availabilityStatus": a.availability_status}
        item["distanceKm"] = (
            haversine_km(lat, lng, a.current_latitude, a.current_longitude)
            if lat is not None and lng is not None and a.current_latitude is not None
            else None
        )
        out.append(item)
    if lat is not None and lng is not None:
        out.sort(key=lambda x: x["distanceKm"] if x["distanceKm"] is not None else 99999)
    return {"ambulances": out}


@router.get("/ambulance-bookings")
def list_ambulance_bookings(
    user: AuthPrincipal = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(AmbulanceBooking)
    if user.role == UserRole.PATIENT:
        pid = user.linked_patient_id or user.sub
        query = query.filter(AmbulanceBooking.patient_id == pid)
    elif user.role == UserRole.AMBULANCE_STAFF and user.linked_ambulance_id:
        query = query.filter(
            (AmbulanceBooking.ambulance_id == user.linked_ambulance_id)
            | (AmbulanceBooking.ambulance_id.is_(None) & (AmbulanceBooking.status == "Requested"))
        )
    elif user.role == UserRole.HOSPITAL_ADMIN:
        query = query.join(Ambulance, Ambulance.id == AmbulanceBooking.ambulance_id).filter(
            Ambulance.hospital_id == user.linked_hospital_id
        )
    elif user.role not in (UserRole.SUPER_ADMIN, UserRole.OPERATIONS_ADMIN):
        raise HTTPException(403, "No ambulance booking scope")
    rows = query.order_by(AmbulanceBooking.created_at.desc()).all()
    return {
        "bookings": [
            {
                "id": b.id,
                "bookingCode": b.booking_code,
                "patientId": b.patient_id
                if user.role != UserRole.AMBULANCE_STAFF or b.ambulance_id
                else None,
                "patientName": b.patient_name
                if user.role != UserRole.AMBULANCE_STAFF or b.ambulance_id
                else None,
                "ambulanceId": b.ambulance_id,
                "ambulanceType": b.ambulance_type,
                "pickupAddress": b.pickup_address
                if user.role != UserRole.AMBULANCE_STAFF or b.ambulance_id
                else None,
                "destinationAddress": b.destination_address
                if user.role != UserRole.AMBULANCE_STAFF or b.ambulance_id
                else None,
                "scheduledAt": b.scheduled_at,
                "contactPhone": b.contact_phone
                if user.role != UserRole.AMBULANCE_STAFF or b.ambulance_id
                else None,
                "notes": b.notes if user.role != UserRole.AMBULANCE_STAFF or b.ambulance_id else None,
                "estimatedFee": b.estimated_fee,
                "status": b.status,
                "dispatchedConfirmed": b.status in {"Accepted", "En Route", "Picked Up", "Completed"},
                "createdAt": b.created_at.isoformat(),
            }
            for b in rows
        ]
    }


@router.post("/ambulance-bookings", status_code=status.HTTP_201_CREATED)
def create_ambulance_booking(
    payload: AmbulanceBookingCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    if payload.ambulanceId and not db.get(Ambulance, payload.ambulanceId):
        raise HTTPException(404, "Ambulance not found")
    bid = create_id("abk")
    code = f"AMB-{datetime.now(timezone.utc).strftime('%y%m')}-{bid[-4:].upper()}"
    fee_map = {
        "Basic Life Support": 1200.0,
        "Advanced Life Support": 2500.0,
        "ICU Ambulance": 4200.0,
        "Oxygen-Supported Ambulance": 1800.0,
        "Inter-Hospital Transfer": 3000.0,
        "Scheduled Patient Transport": 1100.0,
    }
    est_fee = float(fee_map.get(payload.ambulanceType, 1500.0))
    booking = AmbulanceBooking(
        id=bid,
        booking_code=code,
        patient_id=user.linked_patient_id or user.sub,
        patient_name=user.full_name,
        ambulance_id=payload.ambulanceId,
        ambulance_type=payload.ambulanceType,
        pickup_address=payload.pickupAddress.strip(),
        destination_address=payload.destinationAddress.strip(),
        pickup_latitude=payload.pickupLatitude,
        pickup_longitude=payload.pickupLongitude,
        scheduled_at=payload.scheduledAt.strip(),
        contact_phone=payload.contactPhone.strip(),
        notes=(payload.notes or "").strip() or None,
        estimated_fee=est_fee,
        status="Requested",  # Never dispatched until provider actually accepts
    )
    db.add(booking)
    db.add(
        Notification(
            id=create_id("ntf"),
            user_id=user.sub,
            category="AMBULANCE_BOOKING",
            title=f"Ambulance Request Sent ({code})",
            body="Awaiting operator confirmation. For life-threatening emergencies, call local emergency services directly.",
            related_id=bid,
        )
    )
    db.commit()
    db.refresh(booking)
    return {
        "booking": {
            "id": booking.id,
            "bookingCode": booking.booking_code,
            "status": booking.status,
            "dispatchedConfirmed": False,
            "ambulanceType": booking.ambulance_type,
            "estimatedFee": booking.estimated_fee,
        }
    }


@router.post("/ambulance-bookings/{booking_id}/{action}")
def update_ambulance_booking_status(
    booking_id: str,
    action: str,
    user: AuthPrincipal = Depends(
        require_roles(
            UserRole.PATIENT,
            UserRole.AMBULANCE_STAFF,
            UserRole.HOSPITAL_ADMIN,
            UserRole.SUPER_ADMIN,
            UserRole.OPERATIONS_ADMIN,
        )
    ),
    db: Session = Depends(get_db),
):
    booking = db.get(AmbulanceBooking, booking_id)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ambulance booking not found.")
    action_map = {
        "accept": "Accepted",
        "reject": "Rejected",
        "en-route": "En Route",
        "picked-up": "Picked Up",
        "complete": "Completed",
        "cancel": "Cancelled",
    }
    if action not in action_map:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid booking action.")
    if user.role == UserRole.HOSPITAL_ADMIN:
        vehicle = db.get(Ambulance, booking.ambulance_id) if booking.ambulance_id else None
        if not vehicle or vehicle.hospital_id != user.linked_hospital_id:
            raise HTTPException(403, "Booking outside hospital")
    if (
        user.role == UserRole.AMBULANCE_STAFF
        and booking.ambulance_id != user.linked_ambulance_id
        and not (action == "accept" and booking.ambulance_id is None)
    ):
        raise HTTPException(403, "Booking outside crew")
    if user.role == UserRole.PATIENT and (action != "cancel" or booking.patient_id != user.linked_patient_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Patients may only cancel requests."
        )
    previous = {
        "accept": {"Requested"},
        "reject": {"Requested"},
        "en-route": {"Accepted"},
        "picked-up": {"En Route"},
        "complete": {"Picked Up"},
        "cancel": {"Requested", "Accepted"},
    }
    if booking.status not in previous[action]:
        raise HTTPException(409, "Invalid booking transition")
    vehicle_id = booking.ambulance_id
    if action == "accept" and not vehicle_id:
        if user.role != UserRole.AMBULANCE_STAFF:
            raise HTTPException(403, "Assigned ambulance required")
        vehicle_id = user.linked_ambulance_id
    changed = (
        db.query(AmbulanceBooking)
        .filter(
            AmbulanceBooking.id == booking_id,
            AmbulanceBooking.status == booking.status,
            AmbulanceBooking.ambulance_id == booking.ambulance_id,
        )
        .update(
            {AmbulanceBooking.ambulance_id: vehicle_id, AmbulanceBooking.status: action_map[action]},
            synchronize_session=False,
        )
    )
    if not changed:
        raise HTTPException(409, "Booking changed. Refresh and retry.")
    db.refresh(booking)
    db.commit()
    return {
        "booking": {
            "id": booking.id,
            "bookingCode": booking.booking_code,
            "status": booking.status,
            "dispatchedConfirmed": booking.status in {"Accepted", "En Route", "Picked Up", "Completed"},
        }
    }


# ---------------- PROVIDER PORTAL DASHBOARD ----------------


@router.get("/providers/portal/me")
def provider_portal_overview(
    user: AuthPrincipal = Depends(require_roles(*PROVIDER_ROLES)),
    db: Session = Depends(get_db),
):
    prov = db.get(ServiceProvider, user.linked_provider_id) if user.linked_provider_id else None
    if not prov:
        prov = db.query(ServiceProvider).filter(ServiceProvider.user_id == user.sub).first()
    if not prov:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Service provider profile not linked."
        )

    services = db.query(HealthcareService).filter(HealthcareService.provider_id == prov.id).all()
    bookings = (
        db.query(ServiceBooking)
        .filter(ServiceBooking.provider_id == prov.id)
        .order_by(ServiceBooking.created_at.desc())
        .all()
    )
    earnings = sum(b.amount for b in bookings if b.status == "Completed")
    return {
        "provider": {
            "id": prov.id,
            "displayName": prov.display_name,
            "organizationName": prov.organization_name,
            "providerType": prov.provider_type,
            "qualifications": prov.qualifications,
            "licenseNumber": prov.license_number,
            "verificationStatus": prov.verification_status,
            "operatingHours": prov.operating_hours,
            "available": prov.available,
            "rating": prov.rating,
        },
        "services": [
            {
                "id": s.id,
                "category": s.category,
                "name": s.name,
                "price": s.price,
                "pricingUnit": s.pricing_unit,
                "available": s.available,
            }
            for s in services
        ],
        "bookings": [
            {
                "id": b.id,
                "bookingCode": b.booking_code,
                "patientName": b.patient_name,
                "category": b.category,
                "scheduledDate": b.scheduled_date,
                "scheduledTime": b.scheduled_time,
                "amount": b.amount,
                "status": b.status,
            }
            for b in bookings
        ],
        "totalEarnings": earnings,
    }


@router.post("/providers/services", status_code=status.HTTP_201_CREATED)
def provider_add_service(
    payload: ProviderServiceCreate,
    user: AuthPrincipal = Depends(require_roles(*PROVIDER_ROLES)),
    db: Session = Depends(get_db),
):
    prov = db.get(ServiceProvider, user.linked_provider_id) if user.linked_provider_id else None
    if not prov:
        prov = db.query(ServiceProvider).filter(ServiceProvider.user_id == user.sub).first()
    if not prov:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Service provider profile not linked."
        )
    srv = HealthcareService(
        id=create_id("srv"),
        provider_id=prov.id,
        category=payload.category.strip(),
        name=payload.name.strip(),
        description=payload.description.strip(),
        price=payload.price,
        pricing_unit=payload.pricingUnit.strip(),
        requires_prescription=payload.requiresPrescription,
        home_visit_supported=payload.homeVisitSupported,
        available=True,
    )
    db.add(srv)
    db.commit()
    return {"service": {"id": srv.id, "name": srv.name, "category": srv.category, "price": srv.price}}


@router.post("/providers/bookings/{booking_id}/{action}")
def provider_update_booking(
    booking_id: str,
    action: str,
    user: AuthPrincipal = Depends(require_roles(*PROVIDER_ROLES)),
    db: Session = Depends(get_db),
):
    booking = db.get(ServiceBooking, booking_id, with_for_update=True)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found.")
    if user.linked_provider_id and booking.provider_id != user.linked_provider_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden for another provider's booking."
        )
    status_map = {
        "confirm": "Confirmed",
        "start": "In Progress",
        "complete": "Completed",
        "reject": "Rejected",
    }
    if action not in status_map:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported action.")
    previous = {"confirm": "Requested", "reject": "Requested", "start": "Confirmed", "complete": "In Progress"}
    if booking.status != previous[action]:
        raise HTTPException(409, "Invalid service booking transition")
    booking.status = status_map[action]
    db.commit()
    return {"booking": {"id": booking.id, "status": booking.status}}


# ---------------- COMPLETE ADMIN DASHBOARD (5 ADMIN ROLES) ----------------


@router.get("/admin/overview")
def admin_dashboard_overview(
    user: AuthPrincipal = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    transactions = db.query(PaymentTransaction).all()
    total_revenue = sum(t.amount for t in transactions if t.status in {"Paid", "Completed"})
    total_bookings = (
        db.query(Appointment).count()
        + db.query(ServiceBooking).count()
        + db.query(CaretakerBooking).count()
        + db.query(AmbulanceBooking).count()
    )
    pending_bookings = (
        db.query(ServiceBooking).filter(ServiceBooking.status == "Requested").count()
        + db.query(CaretakerBooking).filter(CaretakerBooking.status == "Requested").count()
        + db.query(AmbulanceBooking).filter(AmbulanceBooking.status == "Requested").count()
    )
    active_emergencies = (
        db.query(EmergencyRequest)
        .filter(~EmergencyRequest.status.in_(["PATIENT_ARRIVED", "CANCELLED"]))
        .count()
    )

    return {
        "adminRole": user.role.value,
        "overview": {
            "totalUsers": db.query(User).filter(User.deleted_at.is_(None)).count(),
            "activeUsers": db.query(User).filter(User.active.is_(True), User.deleted_at.is_(None)).count(),
            "registeredDoctors": db.query(Doctor).filter(Doctor.deleted_at.is_(None)).count(),
            "registeredHospitals": db.query(Hospital).filter(Hospital.deleted_at.is_(None)).count(),
            "registeredCaretakers": db.query(Caretaker).count(),
            "registeredNurses": db.query(ServiceProvider)
            .filter(ServiceProvider.provider_type == "NURSE")
            .count(),
            "registeredBloodBanks": db.query(BloodBank).count(),
            "registeredDonors": db.query(BloodDonor).count(),
            "registeredAmbulances": db.query(Ambulance).count(),
            "totalBookings": total_bookings,
            "pendingBookings": pending_bookings,
            "activeEmergencies": active_emergencies,
            "bloodRequests": db.query(BloodRequest).count(),
            "totalTransactions": len(transactions),
            "totalRevenue": total_revenue,
        },
        "note": "Sensitive patient clinical records are omitted from general administrative metrics in accordance with least-privilege privacy controls.",
    }


@router.get("/admin/users")
def admin_list_users(
    user: AuthPrincipal = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.OPERATIONS_ADMIN, UserRole.SUPPORT_ADMIN)
    ),
    db: Session = Depends(get_db),
):
    rows = db.query(User).filter(User.deleted_at.is_(None)).order_by(User.created_at.desc()).all()
    return {
        "users": [
            {
                "id": u.id,
                "email": u.email,
                "fullName": u.full_name,
                "role": u.role,
                "active": u.active,
                "createdAt": u.created_at.isoformat(),
            }
            for u in rows
        ]
    }


@router.patch("/admin/users/{target_user_id}/active")
def admin_toggle_user_active(
    target_user_id: str,
    active: bool = Query(...),
    user: AuthPrincipal = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.OPERATIONS_ADMIN)),
    db: Session = Depends(get_db),
):
    target = db.get(User, target_user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if target.id == user.sub or (target.role in ADMIN_ROLES and user.role != UserRole.SUPER_ADMIN):
        raise HTTPException(403, "Cannot modify this account")
    target.active = active
    log_audit(db, "user", target_user_id, user.sub, user.role.value, "ADMIN_USER_STATUS", {"active": active})
    db.commit()
    return {"id": target.id, "active": target.active}


@router.get("/admin/verifications")
def admin_list_verifications(
    user: AuthPrincipal = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.VERIFICATION_ADMIN, UserRole.OPERATIONS_ADMIN)
    ),
    db: Session = Depends(get_db),
):
    return {
        "bloodBanks": [
            {
                "id": b.id,
                "name": b.name,
                "licenseNumber": b.license_number,
                "city": b.city,
                "verificationStatus": b.verification_status,
            }
            for b in db.query(BloodBank).all()
        ],
        "caretakers": [
            {
                "id": c.id,
                "fullName": c.full_name,
                "qualifications": c.qualifications,
                "verificationStatus": c.verification_status,
                "identityVerified": c.identity_verified,
                "backgroundVerified": c.background_verified,
            }
            for c in db.query(Caretaker).all()
        ],
        "providers": [
            {
                "id": p.id,
                "displayName": p.display_name,
                "providerType": p.provider_type,
                "licenseNumber": p.license_number,
                "verificationStatus": p.verification_status,
            }
            for p in db.query(ServiceProvider).all()
        ],
        "hospitals": [
            {
                "id": h.id,
                "name": h.name,
                "city": h.city,
                "verifiedBadge": h.verified_badge,
            }
            for h in db.query(Hospital).filter(Hospital.deleted_at.is_(None)).all()
        ],
    }


@router.patch("/admin/verify/{entity_type}/{entity_id}")
def admin_verify_entity(
    entity_type: str,
    entity_id: str,
    payload: AdminVerifyBody,
    user: AuthPrincipal = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.VERIFICATION_ADMIN)),
    db: Session = Depends(get_db),
):
    if payload.verificationStatus not in {"Verified", "Rejected", "Pending"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid verificationStatus.")
    obj: BloodBank | Caretaker | ServiceProvider | None
    if entity_type == "blood_bank":
        obj = db.get(BloodBank, entity_id)
    elif entity_type == "caretaker":
        obj = db.get(Caretaker, entity_id)
        if obj and payload.verificationStatus == "Verified":
            obj.identity_verified = True
            obj.background_verified = True
    elif entity_type == "provider":
        obj = db.get(ServiceProvider, entity_id)
    elif entity_type == "hospital":
        hospital = db.get(Hospital, entity_id)
        if hospital:
            hospital.verified_badge = payload.verificationStatus == "Verified"
            log_audit(
                db,
                entity_type,
                entity_id,
                user.sub,
                user.role.value,
                "ADMIN_VERIFY",
                {"status": payload.verificationStatus},
            )
            db.commit()
            return {"id": hospital.id, "verificationStatus": payload.verificationStatus}
        raise HTTPException(404, "Hospital not found")
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported entity_type.")
    if not obj:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Entity not found.")
    obj.verification_status = payload.verificationStatus
    log_audit(
        db,
        entity_type,
        entity_id,
        user.sub,
        user.role.value,
        "ADMIN_VERIFY",
        {"status": payload.verificationStatus},
    )
    db.commit()
    return {"id": obj.id, "verificationStatus": obj.verification_status}


@router.get("/admin/payments")
def admin_list_payments(
    user: AuthPrincipal = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.FINANCE_ADMIN)),
    db: Session = Depends(get_db),
):
    rows = db.query(PaymentTransaction).order_by(PaymentTransaction.created_at.desc()).all()
    return {
        "transactions": [
            {
                "id": t.id,
                "bookingType": t.booking_type,
                "bookingId": t.booking_id,
                "amount": t.amount,
                "currency": t.currency,
                "method": t.method,
                "status": t.status,
                "invoiceNumber": t.invoice_number,
                "createdAt": t.created_at.isoformat(),
            }
            for t in rows
        ]
    }


@router.post("/admin/payments/{payment_id}/refund")
def admin_refund_payment(
    payment_id: str,
    payload: AdminRefundRequest,
    user: AuthPrincipal = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.FINANCE_ADMIN)),
    db: Session = Depends(get_db),
):
    tx = db.get(PaymentTransaction, payment_id)
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found.")
    if not tx.gateway_configured or tx.status not in ("Paid", "Completed"):
        raise HTTPException(409, "No settled payment to refund")
    raise HTTPException(503, "Refund provider not connected")


@router.get("/admin/complaints")
def admin_list_complaints(
    user: AuthPrincipal = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT_ADMIN, UserRole.OPERATIONS_ADMIN)
    ),
    db: Session = Depends(get_db),
):
    rows = db.query(UserComplaint).order_by(UserComplaint.created_at.desc()).all()
    return {
        "complaints": [
            {
                "id": c.id,
                "targetType": c.target_type,
                "targetId": c.target_id,
                "subject": c.subject,
                "description": c.description,
                "status": c.status,
                "resolutionNotes": c.resolution_notes,
            }
            for c in rows
        ]
    }


@router.patch("/admin/complaints/{complaint_id}")
def admin_update_complaint(
    complaint_id: str,
    payload: AdminComplaintUpdate,
    user: AuthPrincipal = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT_ADMIN, UserRole.OPERATIONS_ADMIN)
    ),
    db: Session = Depends(get_db),
):
    c = db.get(UserComplaint, complaint_id)
    if not c:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found.")
    c.status = payload.status
    if payload.resolutionNotes:
        c.resolution_notes = payload.resolutionNotes.strip()
    c.resolved_by_user_id = user.sub
    db.commit()
    return {"id": c.id, "status": c.status}


@router.post("/admin/announcements", status_code=status.HTTP_201_CREATED)
def admin_create_announcement(
    payload: AdminAnnouncementCreate,
    user: AuthPrincipal = Depends(
        require_roles(UserRole.SUPER_ADMIN, UserRole.OPERATIONS_ADMIN, UserRole.SUPPORT_ADMIN)
    ),
    db: Session = Depends(get_db),
):
    ann = AdminAnnouncement(
        id=create_id("ann"),
        title=payload.title.strip(),
        body=payload.body.strip(),
        target_audience=payload.targetAudience.strip(),
        created_by_user_id=user.sub,
    )
    db.add(ann)
    log_audit(
        db,
        "announcement",
        ann.id,
        user.sub,
        user.role.value,
        "ANNOUNCEMENT_SENT",
        {"target": ann.target_audience},
    )
    db.commit()
    return {"announcement": {"id": ann.id, "title": ann.title, "targetAudience": ann.target_audience}}
