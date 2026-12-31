"""REST router for Pass 5 facility assignments, verified lab staff, and pharmacy staff commands."""
import json
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal, UserRole, require_roles
from app.db.session import get_db
from app.models.care_workflows import CareFacilityAssignment
from app.models.diagnostics_recovery import DiagnosticBooking, DiagnosticLab
from app.models.domain import User
from app.models.pharmacy import PharmacyOrder, PharmacyPartner
from app.services.care_workflow_core import (
    LAB_CAPABILITIES,
    PHARMACY_CAPABILITIES,
    default_facility_tenant,
    extract_mutation_context,
    require_facility_assignment,
    utcnow,
)
from app.services.diagnostics_verified_service import (
    lab_accept_and_assign,
    lab_collect_sample,
    lab_reject_booking,
    lab_reject_sample,
    lab_release_or_correct_report,
    lab_start_processing,
    list_lab_staff_queue,
    serialize_booking_full,
)
from app.services.pharmacy_service import _timeline_steps
from app.services.pharmacy_verified_service import (
    list_pharmacy_staff_queue,
    patient_confirm_or_dispute_receipt,
    pharmacy_deliver_order,
    pharmacy_dispatch_order,
    pharmacy_pack_order,
    pharmacy_reject_order,
    pharmacy_verify_order,
    serialize_order_full,
    set_pharmacy_inventory_on_hand,
)
from app.services.serializers import create_id, log_audit

router = APIRouter(tags=["Pass 5 Verified Care Workflows"])


class FacilityAssignmentCreate(BaseModel):
    userId: str = Field(min_length=1, max_length=64)
    facilityType: str = Field(pattern="^(LAB|PHARMACY)$")
    facilityId: str = Field(min_length=1, max_length=64)
    tenantId: Optional[str] = Field(default=None, max_length=64)
    capabilities: list[str] = Field(min_length=1)
    verificationEvidenceRef: str = Field(min_length=3, max_length=191)
    credentialVerified: bool = False
    expiresAt: Optional[str] = None


class FacilityAssignmentRevoke(BaseModel):
    reason: str = Field(min_length=3, max_length=255)


class LabAssignBody(BaseModel):
    expectedVersion: int = Field(ge=1)
    technicianUserId: Optional[str] = None
    technicianName: str = Field(min_length=2, max_length=100)
    technicianPhone: Optional[str] = Field(default=None, max_length=32)
    evidenceRef: str = Field(min_length=3, max_length=191)


class RejectBody(BaseModel):
    expectedVersion: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=500)


class LabCollectBody(BaseModel):
    expectedVersion: int = Field(ge=1)
    verificationOtp: str = Field(min_length=4, max_length=6)
    specimenRef: str = Field(min_length=3, max_length=120)
    accessionNumber: str = Field(min_length=3, max_length=120)
    evidenceRef: str = Field(min_length=3, max_length=191)


class LabSampleRejectBody(BaseModel):
    expectedVersion: int = Field(ge=1)
    reason: str = Field(min_length=3, max_length=500)
    evidenceRef: str = Field(min_length=3, max_length=191)


class LabProcessBody(BaseModel):
    expectedVersion: int = Field(ge=1)
    evidenceRef: str = Field(min_length=3, max_length=191)


class PharmacyInventoryBody(BaseModel):
    pharmacyId: str = Field(min_length=1, max_length=64)
    medicineName: str = Field(min_length=1, max_length=160)
    dosage: Optional[str] = Field(default=None, max_length=80)
    onHand: int = Field(ge=0)


class PharmacyQtyBody(BaseModel):
    expectedVersion: int = Field(ge=1)
    evidenceRef: str = Field(min_length=3, max_length=191)
    lineQuantities: Optional[dict[str, int]] = None


class PharmacyDispatchBody(BaseModel):
    expectedVersion: int = Field(ge=1)
    evidenceRef: str = Field(min_length=3, max_length=191)
    courierName: str = Field(min_length=2, max_length=100)
    courierPhone: Optional[str] = Field(default=None, max_length=32)


class PharmacyDeliverBody(BaseModel):
    expectedVersion: int = Field(ge=1)
    deliveryEventId: str = Field(min_length=3, max_length=80)
    evidenceRef: str = Field(min_length=3, max_length=191)
    lineDeliveredPacks: Optional[dict[str, int]] = None
    uncertainReceipt: bool = False


class PatientReceiptConfirmBody(BaseModel):
    lineId: str = Field(min_length=1, max_length=64)
    receivedUnits: int = Field(ge=0)
    note: Optional[str] = Field(default=None, max_length=500)


# ---------------- ADMIN ASSIGNMENT PROVISIONING ----------------


@router.post("/admin/facility-assignments", status_code=status.HTTP_201_CREATED)
def create_or_update_facility_assignment(
    payload: FacilityAssignmentCreate,
    user: AuthPrincipal = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.VERIFICATION_ADMIN)),
    db: Session = Depends(get_db),
):
    target_user = db.get(User, payload.userId)
    if not target_user or target_user.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Target staff user not found.")
    allowed_caps = LAB_CAPABILITIES if payload.facilityType == "LAB" else PHARMACY_CAPABILITIES
    norm_caps = sorted({c.strip().upper() for c in payload.capabilities})
    invalid = set(norm_caps) - allowed_caps
    if invalid:
        raise HTTPException(status_code=400, detail=f"Unsupported capabilities: {sorted(invalid)}")
    if payload.facilityType == "LAB":
        fac = db.get(DiagnosticLab, payload.facilityId)
        if not fac:
            raise HTTPException(status_code=404, detail="Diagnostic lab not found.")
        tenant_id = payload.tenantId or fac.tenant_id or default_facility_tenant("LAB", fac.id)
        fac.tenant_id = tenant_id
    else:
        fac_p = db.get(PharmacyPartner, payload.facilityId)
        if not fac_p:
            raise HTTPException(status_code=404, detail="Pharmacy partner not found.")
        tenant_id = payload.tenantId or fac_p.tenant_id or default_facility_tenant("PHARMACY", fac_p.id)
        fac_p.tenant_id = tenant_id

    expires_at = None
    if payload.expiresAt:
        expires_at = datetime.fromisoformat(payload.expiresAt.replace("Z", "+00:00"))
    row = (
        db.query(CareFacilityAssignment)
        .filter(
            CareFacilityAssignment.user_id == payload.userId,
            CareFacilityAssignment.facility_type == payload.facilityType,
            CareFacilityAssignment.facility_id == payload.facilityId,
        )
        .first()
    )
    if row:
        row.tenant_id = tenant_id
        row.capabilities_json = json.dumps(norm_caps)
        row.verification_evidence_ref = payload.verificationEvidenceRef.strip()
        row.credential_verified = bool(payload.credentialVerified)
        row.active = True
        row.revoked_at = None
        row.revoked_reason = None
        row.expires_at = expires_at
        row.granted_by_user_id = user.sub
        row.updated_at = utcnow()
    else:
        row = CareFacilityAssignment(
            id=create_id("cfa"),
            user_id=payload.userId,
            facility_type=payload.facilityType,
            facility_id=payload.facilityId,
            tenant_id=tenant_id,
            capabilities_json=json.dumps(norm_caps),
            verification_evidence_ref=payload.verificationEvidenceRef.strip(),
            credential_verified=bool(payload.credentialVerified),
            active=True,
            valid_from=utcnow(),
            expires_at=expires_at,
            granted_by_user_id=user.sub,
        )
        db.add(row)
    log_audit(
        db,
        "care_facility_assignment",
        row.id,
        user.sub,
        user.role.value,
        "FACILITY_ASSIGNMENT_GRANTED",
        {"facilityType": payload.facilityType, "facilityId": payload.facilityId, "caps": norm_caps},
    )
    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "userId": row.user_id,
        "facilityType": row.facility_type,
        "facilityId": row.facility_id,
        "tenantId": row.tenant_id,
        "capabilities": norm_caps,
        "credentialVerified": bool(row.credential_verified),
        "active": bool(row.active),
        "note": "Identity check and facility assignment do not constitute statutory professional licensing.",
    }


@router.post("/admin/facility-assignments/{assignment_id}/revoke")
def revoke_facility_assignment(
    assignment_id: str,
    payload: FacilityAssignmentRevoke,
    user: AuthPrincipal = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.VERIFICATION_ADMIN)),
    db: Session = Depends(get_db),
):
    row = db.get(CareFacilityAssignment, assignment_id)
    if not row:
        raise HTTPException(status_code=404, detail="Assignment not found.")
    row.active = False
    row.revoked_at = utcnow()
    row.revoked_reason = payload.reason.strip()
    row.updated_at = utcnow()
    log_audit(
        db,
        "care_facility_assignment",
        row.id,
        user.sub,
        user.role.value,
        "FACILITY_ASSIGNMENT_REVOKED",
        {"facilityType": row.facility_type, "facilityId": row.facility_id},
    )
    db.commit()
    return {"id": row.id, "active": False, "revokedAt": row.revoked_at.isoformat()}


# ---------------- VERIFIED LAB STAFF ROUTES ----------------


@router.get("/diagnostics/staff/queue")
def get_lab_staff_queue(
    status_filter: Optional[str] = Query(default="all", alias="status"),
    user: AuthPrincipal = Depends(require_roles(UserRole.LAB_STAFF)),
    db: Session = Depends(get_db),
):
    return list_lab_staff_queue(db, user, status_filter=status_filter)


@router.get("/diagnostics/staff/bookings/{booking_id}")
def get_lab_staff_booking_detail(
    booking_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.LAB_STAFF)),
    db: Session = Depends(get_db),
):
    b = db.get(DiagnosticBooking, booking_id)
    if not b:
        raise HTTPException(status_code=404, detail="Diagnostic booking not found.")
    require_facility_assignment(db, user, facility_type="LAB", facility_id=b.lab_id)
    return serialize_booking_full(db, b, include_otp=False)


@router.post("/diagnostics/bookings/{booking_id}/accept-assign")
def post_lab_accept_assign(
    booking_id: str,
    payload: LabAssignBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.LAB_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return lab_accept_and_assign(
        db, user, booking_id, ctx=ctx, expected_version=payload.expectedVersion,
        technician_user_id=payload.technicianUserId, technician_name=payload.technicianName,
        technician_phone=payload.technicianPhone, evidence_ref=payload.evidenceRef,
    )


@router.post("/diagnostics/bookings/{booking_id}/reject")
def post_lab_reject(
    booking_id: str,
    payload: RejectBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.LAB_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return lab_reject_booking(db, user, booking_id, ctx=ctx, expected_version=payload.expectedVersion, reason=payload.reason)


@router.post("/diagnostics/bookings/{booking_id}/collect-sample")
def post_lab_collect_sample(
    booking_id: str,
    payload: LabCollectBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.LAB_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return lab_collect_sample(
        db, user, booking_id, ctx=ctx, expected_version=payload.expectedVersion,
        verification_otp=payload.verificationOtp, specimen_ref=payload.specimenRef,
        accession_number=payload.accessionNumber, evidence_ref=payload.evidenceRef,
    )


@router.post("/diagnostics/bookings/{booking_id}/reject-sample")
def post_lab_reject_sample(
    booking_id: str,
    payload: LabSampleRejectBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.LAB_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return lab_reject_sample(
        db, user, booking_id, ctx=ctx, expected_version=payload.expectedVersion,
        reason=payload.reason, evidence_ref=payload.evidenceRef,
    )


@router.post("/diagnostics/bookings/{booking_id}/start-processing")
def post_lab_start_processing(
    booking_id: str,
    payload: LabProcessBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.LAB_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return lab_start_processing(
        db, user, booking_id, ctx=ctx, expected_version=payload.expectedVersion,
        evidence_ref=payload.evidenceRef,
    )


@router.post("/diagnostics/bookings/{booking_id}/release-report")
async def post_lab_release_report(
    booking_id: str,
    request: Request,
    expectedVersion: int = Form(..., ge=1),
    specimenRef: str = Form(..., min_length=3, max_length=120),
    accessionNumber: str = Form(..., min_length=3, max_length=120),
    evidenceRef: str = Form(..., min_length=3, max_length=191),
    structuredMeasurementsJson: Optional[str] = Form(default=None),
    file: UploadFile = File(...),
    user: AuthPrincipal = Depends(require_roles(UserRole.LAB_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return await lab_release_or_correct_report(
        db, user, booking_id, ctx=ctx, expected_version=expectedVersion,
        specimen_ref=specimenRef, accession_number=accessionNumber, evidence_ref=evidenceRef,
        file=file, structured_measurements_json=structuredMeasurementsJson, is_correction=False,
    )


@router.post("/diagnostics/bookings/{booking_id}/correct-report")
async def post_lab_correct_report(
    booking_id: str,
    request: Request,
    expectedVersion: int = Form(..., ge=1),
    specimenRef: str = Form(..., min_length=3, max_length=120),
    accessionNumber: str = Form(..., min_length=3, max_length=120),
    evidenceRef: str = Form(..., min_length=3, max_length=191),
    correctionReason: str = Form(..., min_length=3, max_length=500),
    structuredMeasurementsJson: Optional[str] = Form(default=None),
    file: UploadFile = File(...),
    user: AuthPrincipal = Depends(require_roles(UserRole.LAB_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return await lab_release_or_correct_report(
        db, user, booking_id, ctx=ctx, expected_version=expectedVersion,
        specimen_ref=specimenRef, accession_number=accessionNumber, evidence_ref=evidenceRef,
        file=file, structured_measurements_json=structuredMeasurementsJson,
        correction_reason=correctionReason, is_correction=True,
    )


# ---------------- VERIFIED PHARMACY STAFF ROUTES ----------------


@router.get("/pharmacy/staff/queue")
def get_pharmacy_staff_queue(
    status_filter: Optional[str] = Query(default="all", alias="status"),
    user: AuthPrincipal = Depends(require_roles(UserRole.PHARMACY_STAFF)),
    db: Session = Depends(get_db),
):
    return list_pharmacy_staff_queue(db, user, status_filter=status_filter)


@router.get("/pharmacy/staff/orders/{order_id}")
def get_pharmacy_staff_order_detail(
    order_id: str,
    user: AuthPrincipal = Depends(require_roles(UserRole.PHARMACY_STAFF)),
    db: Session = Depends(get_db),
):
    o = db.get(PharmacyOrder, order_id)
    if not o:
        raise HTTPException(status_code=404, detail="Pharmacy order not found.")
    require_facility_assignment(db, user, facility_type="PHARMACY", facility_id=o.pharmacy_id)
    return serialize_order_full(db, o, timeline_steps=_timeline_steps(o))


@router.post("/pharmacy/staff/inventory")
def post_pharmacy_inventory_ledger(
    payload: PharmacyInventoryBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.PHARMACY_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return set_pharmacy_inventory_on_hand(
        db, user, pharmacy_id=payload.pharmacyId, medicine_name=payload.medicineName,
        dosage=payload.dosage, on_hand=payload.onHand, ctx=ctx,
    )


@router.post("/pharmacy/orders/{order_id}/verify")
def post_pharmacy_verify(
    order_id: str,
    payload: PharmacyQtyBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.PHARMACY_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return pharmacy_verify_order(
        db, user, order_id, ctx=ctx, expected_version=payload.expectedVersion,
        evidence_ref=payload.evidenceRef, line_quantities=payload.lineQuantities,
    )


@router.post("/pharmacy/orders/{order_id}/reject")
def post_pharmacy_reject(
    order_id: str,
    payload: RejectBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.PHARMACY_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return pharmacy_reject_order(db, user, order_id, ctx=ctx, expected_version=payload.expectedVersion, reason=payload.reason)


@router.post("/pharmacy/orders/{order_id}/pack")
def post_pharmacy_pack(
    order_id: str,
    payload: PharmacyQtyBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.PHARMACY_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return pharmacy_pack_order(
        db, user, order_id, ctx=ctx, expected_version=payload.expectedVersion,
        evidence_ref=payload.evidenceRef, line_quantities=payload.lineQuantities,
    )


@router.post("/pharmacy/orders/{order_id}/dispatch")
def post_pharmacy_dispatch(
    order_id: str,
    payload: PharmacyDispatchBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.PHARMACY_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return pharmacy_dispatch_order(
        db, user, order_id, ctx=ctx, expected_version=payload.expectedVersion,
        evidence_ref=payload.evidenceRef, courier_name=payload.courierName, courier_phone=payload.courierPhone,
    )


@router.post("/pharmacy/orders/{order_id}/deliver")
def post_pharmacy_deliver(
    order_id: str,
    payload: PharmacyDeliverBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.PHARMACY_STAFF)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request)
    return pharmacy_deliver_order(
        db, user, order_id, ctx=ctx, expected_version=payload.expectedVersion,
        delivery_event_id=payload.deliveryEventId, evidence_ref=payload.evidenceRef,
        line_delivered_packs=payload.lineDeliveredPacks, uncertain_receipt=payload.uncertainReceipt,
    )


@router.post("/pharmacy/orders/{order_id}/confirm-receipt")
def post_patient_confirm_receipt(
    order_id: str,
    payload: PatientReceiptConfirmBody,
    request: Request,
    user: AuthPrincipal = Depends(require_roles(UserRole.PATIENT)),
    db: Session = Depends(get_db),
):
    ctx = extract_mutation_context(request, require_idempotency=False, require_tenant=False)
    return patient_confirm_or_dispute_receipt(
        db, user, order_id, ctx=ctx, line_id=payload.lineId,
        received_units=payload.receivedUnits, note=payload.note,
    )
