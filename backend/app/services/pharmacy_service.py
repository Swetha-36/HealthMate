"""Business logic for Connected Pharmacy Refill & Live Order Tracking."""
import hashlib
import math
import secrets
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, UserRole
from app.models.domain import (
    FamilyAccessPermission,
    MedicalDocument,
    Medicine,
    Notification,
    Patient,
)
from app.models.pharmacy import PharmacyOrder, PharmacyOrderItem, PharmacyPartner
from app.schemas.pharmacy import PharmacyOrderCreateRequest
from app.services.care_workflow_core import append_event_and_outbox, default_facility_tenant
from app.services.pharmacy_verified_service import (
    _release_order_reservations,
    ensure_fulfillment_lines,
    serialize_order_full,
)
from app.services.serializers import create_id, log_audit

STATUS_SEQUENCE = (
    "placed",
    "pharmacist_verified",
    "packed",
    "out_for_delivery",
    "delivered",
)

TIMELINE_LABELS = {
    "placed": "Order Placed",
    "pharmacist_verified": "Pharmacist Verified",
    "packed": "Packed & Sealed",
    "out_for_delivery": "Out for Delivery",
    "delivered": "Delivered",
}

FREE_DELIVERY_THRESHOLD_INR = 499.0
RECURRING_DISCOUNT_RATE = 0.05

SEEDED_PARTNERS: tuple[dict[str, Any], ...] = (
    {
        "id": "ph_apollo_jubilee",
        "name": "Apollo Pharmacy — Jubilee Hills",
        "license_number": "TG-HYD-20B-48291",
        "area": "Jubilee Hills",
        "city": "Hyderabad",
        "distance_km": 1.4,
        "eta_minutes": 22,
        "rating": 4.8,
        "is_24x7": True,
        "delivery_fee_inr": 25.0,
        "phone": "+91 40 2355 4810",
    },
    {
        "id": "ph_medplus_banjara",
        "name": "MedPlus Clinical Care — Banjara Hills",
        "license_number": "TG-HYD-20B-51904",
        "area": "Banjara Hills",
        "city": "Hyderabad",
        "distance_km": 2.1,
        "eta_minutes": 28,
        "rating": 4.7,
        "is_24x7": True,
        "delivery_fee_inr": 20.0,
        "phone": "+91 40 2331 9044",
    },
    {
        "id": "ph_wellness_madhapur",
        "name": "Wellness Forever 24x7 — Madhapur",
        "license_number": "TG-HYD-20B-60312",
        "area": "Madhapur",
        "city": "Hyderabad",
        "distance_km": 3.0,
        "eta_minutes": 34,
        "rating": 4.6,
        "is_24x7": True,
        "delivery_fee_inr": 30.0,
        "phone": "+91 40 4852 7711",
    },
    {
        "id": "ph_srisai_kondapur",
        "name": "Sri Sai Licensed Chemist — Kondapur",
        "license_number": "TG-HYD-20B-39177",
        "area": "Kondapur",
        "city": "Hyderabad",
        "distance_km": 3.8,
        "eta_minutes": 38,
        "rating": 4.5,
        "is_24x7": False,
        "delivery_fee_inr": 15.0,
        "phone": "+91 40 2300 6621",
    },
    {
        "id": "ph_careline_secbad",
        "name": "CareLine Pharmacy — Secunderabad",
        "license_number": "TG-HYD-20B-71408",
        "area": "Secunderabad",
        "city": "Hyderabad",
        "distance_km": 5.2,
        "eta_minutes": 45,
        "rating": 4.7,
        "is_24x7": False,
        "delivery_fee_inr": 25.0,
        "phone": "+91 40 2784 1900",
    },
)

CATALOG_PRICE_MAP: dict[str, tuple[float, int, bool]] = {
    # lowercase keyword -> (unit_price_inr, units_per_pack, rx_required)
    "metformin": (78.0, 15, True),
    "telmisartan": (132.0, 15, True),
    "atorvastatin": (145.0, 15, True),
    "amlodipine": (62.0, 15, True),
    "lisinopril": (94.0, 15, True),
    "pantoprazole": (118.0, 15, True),
    "dolo": (34.0, 15, False),
    "paracetamol": (30.0, 15, False),
    "ors": (22.0, 1, False),
    "folic acid": (42.0, 30, False),
    "vitamin d3": (165.0, 4, False),
    "cetirizine": (28.0, 10, False),
    "thyroxine": (135.0, 100, True),
    "levothyroxine": (135.0, 100, True),
    "aspirin": (38.0, 14, True),
}


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_partners_seeded(db: Session) -> None:
    existing = db.query(PharmacyPartner.id).first()
    if existing:
        return
    for row in SEEDED_PARTNERS:
        db.add(PharmacyPartner(**row, is_active=True))
    db.flush()


def _estimate_price_and_meta(medicine_name: str, partner_id: Optional[str] = None) -> tuple[float, int, bool]:
    key = medicine_name.strip().lower()
    base_price = 95.0
    units_per_pack = 15
    rx_required = True
    matched = False
    for token, (price, units, rx_flag) in CATALOG_PRICE_MAP.items():
        if token in key:
            base_price = price
            units_per_pack = units
            rx_required = rx_flag
            matched = True
            break
    if not matched:
        digest = int(hashlib.sha256(key.encode("utf-8")).hexdigest()[:6], 16)
        base_price = float(55 + (digest % 190))

    if partner_id:
        offset_digest = int(hashlib.sha256(f"{partner_id}:{key}".encode("utf-8")).hexdigest()[:4], 16)
        variance = ((offset_digest % 13) - 6) * 1.5
        base_price = max(18.0, round(base_price + variance, 2))
    return round(base_price, 2), units_per_pack, rx_required


def _partner_out(partner: PharmacyPartner, item_names: Optional[list[str]] = None) -> dict[str, Any]:
    names = [n.strip() for n in (item_names or []) if n and n.strip()]
    digest = int(hashlib.sha256(partner.id.encode("utf-8")).hexdigest()[:4], 16)
    stock_status = "Limited Stock" if (digest % 5 == 4) else "In Stock"
    item_prices = {}
    for name in names:
        price, units, rx = _estimate_price_and_meta(name, partner.id)
        item_prices[name] = {
            "unitPriceInr": price,
            "unitsPerPack": units,
            "rxRequired": rx,
        }
    return {
        "id": partner.id,
        "name": partner.name,
        "licenseNumber": partner.license_number,
        "area": partner.area,
        "city": partner.city,
        "distanceKm": partner.distance_km,
        "etaMinutes": partner.eta_minutes,
        "rating": partner.rating,
        "is24x7": bool(partner.is_24x7),
        "deliveryFeeInr": partner.delivery_fee_inr,
        "phone": partner.phone,
        "stockStatus": stock_status,
        "verified": True,
        "itemPrices": item_prices,
    }


def _timeline_steps(order: PharmacyOrder) -> list[dict[str, Any]]:
    if order.status == "cancelled":
        return [
            {
                "key": "placed",
                "label": TIMELINE_LABELS["placed"],
                "state": "completed",
                "timestamp": order.created_at.isoformat() if order.created_at else None,
            },
            {
                "key": "cancelled",
                "label": "Order Cancelled",
                "state": "cancelled",
                "timestamp": order.updated_at.isoformat() if order.updated_at else None,
            },
        ]

    current_idx = STATUS_SEQUENCE.index(order.status) if order.status in STATUS_SEQUENCE else 0
    steps = []
    for idx, step_key in enumerate(STATUS_SEQUENCE):
        if idx < current_idx or (step_key == "delivered" and order.status == "delivered"):
            state = "completed"
        elif idx == current_idx:
            state = "active"
        else:
            state = "pending"
        ts = None
        if step_key == "placed" and order.created_at:
            ts = order.created_at.isoformat()
        elif step_key == "delivered" and order.delivered_at:
            ts = order.delivered_at.isoformat()
        elif idx == current_idx and order.updated_at:
            ts = order.updated_at.isoformat()
        steps.append(
            {
                "key": step_key,
                "label": TIMELINE_LABELS[step_key],
                "state": state,
                "timestamp": ts,
            }
        )
    return steps


def _authorized_patient_targets(db: Session, user: AuthPrincipal) -> list[dict[str, Any]]:
    targets: list[dict[str, Any]] = []
    seen_patient_ids: set[str] = set()

    if user.linked_patient_id:
        patient = db.query(Patient).filter(Patient.id == user.linked_patient_id).first()
        targets.append(
            {
                "patientScope": "self",
                "familyMemberId": None,
                "patientId": user.linked_patient_id,
                "recipientName": patient.full_name if patient else (user.full_name or "You"),
                "relationship": "Self",
                "phone": (patient.phone or "") if patient else "",
                "address": (patient.address or "") if patient else "",
            }
        )
        seen_patient_ids.add(user.linked_patient_id)

    family_rows = (
        db.query(FamilyAccessPermission)
        .filter(
            (FamilyAccessPermission.granted_by_user_id == user.sub)
            | (FamilyAccessPermission.caregiver_user_id == user.sub)
        )
        .all()
    )
    for row in family_rows:
        if row.invitation_status == "Revoked":
            continue
        if not row.can_view_medicines:
            continue
        if row.patient_id in seen_patient_ids:
            continue
        seen_patient_ids.add(row.patient_id)
        patient = db.query(Patient).filter(Patient.id == row.patient_id).first()
        targets.append(
            {
                "patientScope": "family_member",
                "familyMemberId": row.id,
                "patientId": row.patient_id,
                "recipientName": row.member_name or (patient.full_name if patient else "Family Member"),
                "relationship": row.relationship or "Family",
                "phone": row.phone or (patient.phone if patient and patient.phone else ""),
                "address": (patient.address if patient and patient.address else ""),
            }
        )
    return targets


def compute_refill_suggestions(db: Session, user: AuthPrincipal) -> dict[str, Any]:
    targets = _authorized_patient_targets(db, user)
    groups: list[dict[str, Any]] = []
    all_low_stock: list[dict[str, Any]] = []

    for tgt in targets:
        meds = (
            db.query(Medicine)
            .filter(
                Medicine.patient_id == tgt["patientId"],
                Medicine.status == "Active",
                Medicine.deleted_at.is_(None),
            )
            .order_by(Medicine.name.asc())
            .all()
        )
        suggestions = []
        for med in meds:
            daily_doses = max(1, len(med.scheduled_timings or ["08:00"]))
            threshold = med.refill_threshold if med.refill_threshold is not None else 5
            remaining = med.pills_remaining
            days_left = math.floor(remaining / daily_doses) if remaining is not None else None
            is_low = remaining is not None and remaining <= threshold
            is_critical = remaining is not None and (remaining <= 0 or (days_left is not None and days_left <= 2))
            est_price, units_per_pack, rx_required = _estimate_price_and_meta(med.name)
            entry = {
                "medicineId": med.id,
                "medicineName": med.name,
                "dosage": med.dosage,
                "category": med.category,
                "pillsRemaining": remaining,
                "refillThreshold": threshold,
                "dailyDoses": daily_doses,
                "estimatedDaysLeft": days_left,
                "lowStock": is_low,
                "critical": is_critical,
                "rxRequired": rx_required,
                "suggestedUnitPriceInr": est_price,
                "suggestedUnitsPerPack": units_per_pack,
                "patientScope": tgt["patientScope"],
                "familyMemberId": tgt["familyMemberId"],
                "recipientName": tgt["recipientName"],
                "relationship": tgt["relationship"],
            }
            if is_low:
                suggestions.append(entry)
                all_low_stock.append(entry)

        if suggestions:
            groups.append(
                {
                    "patientScope": tgt["patientScope"],
                    "familyMemberId": tgt["familyMemberId"],
                    "patientId": tgt["patientId"],
                    "recipientName": tgt["recipientName"],
                    "relationship": tgt["relationship"],
                    "suggestions": suggestions,
                }
            )

    return {
        "totalLowStock": len(all_low_stock),
        "criticalCount": sum(1 for item in all_low_stock if item["critical"]),
        "groups": groups,
        "items": all_low_stock,
    }


def list_partners(
    db: Session,
    city: Optional[str] = None,
    query: Optional[str] = None,
    item_names: Optional[list[str]] = None,
) -> dict[str, Any]:
    ensure_partners_seeded(db)
    db.commit()
    q = db.query(PharmacyPartner).filter(PharmacyPartner.is_active.is_(True))
    if city and city.strip():
        city_lower = city.strip().lower()
        city_matches = q.filter(PharmacyPartner.city.ilike(f"%{city_lower}%")).all()
        partners = city_matches if city_matches else q.all()
    else:
        partners = q.all()

    if query and query.strip():
        term = query.strip().lower()
        partners = [
            p
            for p in partners
            if term in p.name.lower() or term in p.area.lower() or term in p.license_number.lower()
        ]

    partners.sort(key=lambda p: p.distance_km)
    return {
        "partners": [_partner_out(p, item_names) for p in partners],
    }


def create_order(
    db: Session,
    user: AuthPrincipal,
    payload: PharmacyOrderCreateRequest,
) -> dict[str, Any]:
    ensure_partners_seeded(db)
    partner = (
        db.query(PharmacyPartner)
        .filter(PharmacyPartner.id == payload.pharmacyId, PharmacyPartner.is_active.is_(True))
        .first()
    )
    if not partner:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected licensed pharmacy partner not found.",
        )
    settings = get_settings()
    if settings.environment in {"production", "staging"} and not partner.verified_fulfillment:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="This pharmacy is not enabled for verified fulfillment in this environment.",
        )

    requires_rx = any(item.rxRequired for item in payload.items)
    has_rx_proof = bool(
        (payload.prescriptionRecordId and payload.prescriptionRecordId.strip())
        or (payload.prescriptionAttachmentUri and payload.prescriptionAttachmentUri.strip())
        or payload.pharmacistCallbackRequested
    )
    if requires_rx and not has_rx_proof:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                "Prescription verification required: attach a prescription record/photo "
                "or request a licensed pharmacist callback before placing this order."
            ),
        )

    if payload.patientScope == "family_member" and payload.familyMemberId:
        fam = (
            db.query(FamilyAccessPermission)
            .filter(FamilyAccessPermission.id == payload.familyMemberId)
            .first()
        )
        if fam and fam.granted_by_user_id != user.sub and fam.caregiver_user_id != user.sub:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to order medicines for this family member.",
            )

    rx_version = None
    if payload.prescriptionRecordId and payload.prescriptionRecordId.strip():
        rx_doc = db.get(MedicalDocument, payload.prescriptionRecordId.strip())
        allowed_pids = {t["patientId"] for t in _authorized_patient_targets(db, user)}
        if (
            not rx_doc
            or rx_doc.deleted_at is not None
            or not rx_doc.is_current
            or rx_doc.patient_id not in allowed_pids
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Referenced prescription record is missing, inaccessible, or superseded.",
            )
        rx_version = int(rx_doc.version_number or 1)

    order_id = create_id("rxord")
    order_number = f"HM-RX-{1000 + (secrets.randbelow(9000))}"
    while db.query(PharmacyOrder.id).filter(PharmacyOrder.order_number == order_number).first():
        order_number = f"HM-RX-{1000 + (secrets.randbelow(9000))}"

    subtotal = 0.0
    item_models: list[PharmacyOrderItem] = []
    for raw in payload.items:
        est_price, est_units, _rx = _estimate_price_and_meta(raw.medicineName, partner.id)
        unit_price = round(raw.unitPriceInr if raw.unitPriceInr is not None and raw.unitPriceInr > 0 else est_price, 2)
        units_per_pack = raw.unitsPerPack or est_units
        line_total = round(unit_price * raw.packQuantity, 2)
        subtotal += line_total
        item_models.append(
            PharmacyOrderItem(
                id=create_id("rxitem"),
                order_id=order_id,
                medicine_id=raw.medicineId,
                medicine_name=raw.medicineName.strip(),
                dosage=raw.dosage,
                rx_required=bool(raw.rxRequired),
                pack_quantity=raw.packQuantity,
                units_per_pack=units_per_pack,
                unit_price_inr=unit_price,
                line_total_inr=line_total,
            )
        )

    subtotal = round(subtotal, 2)
    delivery_fee = 0.0 if subtotal >= FREE_DELIVERY_THRESHOLD_INR else round(partner.delivery_fee_inr, 2)
    discount = round(subtotal * RECURRING_DISCOUNT_RATE, 2) if payload.isRecurring else 0.0
    total = round(max(0.0, subtotal + delivery_fee - discount), 2)

    now = utcnow()
    tenant_id = partner.tenant_id or default_facility_tenant("PHARMACY", partner.id)
    order = PharmacyOrder(
        id=order_id,
        order_number=order_number,
        user_id=user.sub,
        patient_scope=payload.patientScope,
        family_member_id=payload.familyMemberId,
        recipient_name=payload.recipientName.strip(),
        delivery_city=payload.deliveryCity.strip(),
        delivery_address=payload.deliveryAddress.strip(),
        recipient_phone=payload.recipientPhone.strip(),
        pharmacy_id=partner.id,
        pharmacy_name=partner.name,
        tenant_id=tenant_id,
        prescription_record_id=payload.prescriptionRecordId,
        prescription_version=rx_version,
        prescription_attachment_uri=payload.prescriptionAttachmentUri,
        pharmacist_callback_requested=bool(payload.pharmacistCallbackRequested),
        status="placed",
        version=1,
        payment_method=payload.paymentMethod,
        subtotal_inr=subtotal,
        delivery_fee_inr=delivery_fee,
        discount_inr=discount,
        total_inr=total,
        eta_minutes=partner.eta_minutes,
        # Never invent courier details before actual dispatch evidence is recorded.
        courier_name=None,
        courier_phone=None,
        stock_restocked=False,
        legacy_unverified=False,
        has_reconciliation_issue=False,
        is_recurring=bool(payload.isRecurring),
        recurring_interval_days=payload.recurringIntervalDays if payload.isRecurring else None,
        notes=payload.notes,
        created_at=now,
        updated_at=now,
    )
    order.items = item_models
    db.add(order)
    db.flush()
    ensure_fulfillment_lines(db, order)
    append_event_and_outbox(
        db,
        tenant_id=tenant_id,
        aggregate_type="pharmacy_order",
        aggregate_id=order.id,
        action="PHARMACY_ORDER_PLACED",
        previous_state=None,
        next_state="placed",
        version=1,
        actor=user,
        organization_id=partner.id,
        correlation_id=create_id("corr"),
    )

    db.add(
        Notification(
            id=create_id("notif"),
            user_id=user.sub,
            category="PHARMACY_ORDER",
            title=f"Pharmacy Order {order_number} Requested",
            body=f"Sent to {partner.name} for {order.recipient_name}. Awaiting pharmacist verification.",
            related_id=order.id,
            is_read=False,
        )
    )

    log_audit(
        db,
        "pharmacy_order",
        order.id,
        user.sub,
        user.role,
        "PHARMACY_ORDER_CREATED",
        {"orderNumber": order_number, "pharmacyId": partner.id, "totalInr": total},
    )
    db.commit()
    db.refresh(order)
    return serialize_order_full(db, order, timeline_steps=_timeline_steps(order))


def list_orders(
    db: Session,
    user: AuthPrincipal,
    status_filter: Optional[str] = "all",
) -> dict[str, Any]:
    q = db.query(PharmacyOrder).filter(PharmacyOrder.user_id == user.sub)
    if status_filter == "active":
        q = q.filter(PharmacyOrder.status.notin_(("delivered", "cancelled", "rejected")))
    rows = q.order_by(PharmacyOrder.created_at.desc()).all()
    return {
        "orders": [serialize_order_full(db, row, timeline_steps=_timeline_steps(row)) for row in rows],
    }


def _get_owned_order(db: Session, user: AuthPrincipal, order_id: str) -> PharmacyOrder:
    order = db.query(PharmacyOrder).filter(PharmacyOrder.id == order_id).first()
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pharmacy order not found.",
        )
    if order.user_id != user.sub:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access this pharmacy order.",
        )
    return order


def get_order_detail(db: Session, user: AuthPrincipal, order_id: str) -> dict[str, Any]:
    order = _get_owned_order(db, user, order_id)
    return serialize_order_full(db, order, timeline_steps=_timeline_steps(order))


def advance_order_status(db: Session, user: AuthPrincipal, order_id: str) -> dict[str, Any]:
    if user.role == UserRole.PATIENT:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Patients cannot advance pharmacy order status. Authorized pharmacy staff must fulfill orders.",
        )
    raise HTTPException(
        status_code=status.HTTP_410_GONE,
        detail="Generic advance-status is retired. Use explicit pharmacy action endpoints.",
    )


def cancel_order(db: Session, user: AuthPrincipal, order_id: str) -> dict[str, Any]:
    order = _get_owned_order(db, user, order_id)
    if order.status not in ("placed", "pharmacist_verified"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Order cannot be cancelled once it is {order.status.replace('_', ' ')}.",
        )
    prev = order.status
    _release_order_reservations(db, order)
    order.status = "cancelled"
    order.version = int(order.version or 1) + 1
    order.eta_minutes = 0
    order.updated_at = utcnow()
    append_event_and_outbox(
        db,
        tenant_id=order.tenant_id or default_facility_tenant("PHARMACY", order.pharmacy_id),
        aggregate_type="pharmacy_order",
        aggregate_id=order.id,
        action="PHARMACY_ORDER_CANCELLED",
        previous_state=prev,
        next_state="cancelled",
        version=order.version,
        actor=user,
        organization_id=order.pharmacy_id,
        correlation_id=create_id("corr"),
    )
    log_audit(
        db,
        "pharmacy_order",
        order.id,
        user.sub,
        user.role,
        "PHARMACY_ORDER_CANCELLED",
        {"orderNumber": order.order_number},
    )
    db.commit()
    db.refresh(order)
    return serialize_order_full(db, order, timeline_steps=_timeline_steps(order))
