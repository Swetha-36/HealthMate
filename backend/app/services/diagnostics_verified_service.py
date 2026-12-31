"""Pass 5 verified lab diagnostics staff actions, artifact release, and versioned corrections."""
import hashlib
import json
import re
import secrets
from pathlib import Path
from typing import Any, Optional

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal
from app.core.security import encrypt_bytes
from app.models.care_workflows import DiagnosticReportVersion, WorkflowEvent
from app.models.diagnostics_recovery import DiagnosticBooking, DiagnosticLab
from app.models.domain import MedicalDocument
from app.services.care_workflow_core import (
    MutationContext,
    append_event_and_outbox,
    canonical_digest,
    check_idempotency,
    default_facility_tenant,
    list_active_facility_assignments,
    raise_version_conflict,
    require_facility_assignment,
    save_idempotency,
    utcnow,
)
from app.services.serializers import create_id

ALLOWED_LAB_REPORT_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg"}


def _validate_lab_artifact(ext: str, content: bytes, max_bytes: int) -> None:
    if ext not in ALLOWED_LAB_REPORT_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF, PNG, JPG, or JPEG lab report artifacts are permitted.",
        )
    if not content or len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
            if len(content) > max_bytes
            else status.HTTP_400_BAD_REQUEST,
            detail="Lab report artifact is empty or exceeds the maximum upload size.",
        )
    valid = (
        (ext == ".pdf" and content.startswith(b"%PDF-"))
        or (ext == ".png" and content.startswith(b"\x89PNG\r\n\x1a\n"))
        or (ext in {".jpg", ".jpeg"} and content.startswith(b"\xff\xd8\xff"))
    )
    if not valid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Artifact binary signature does not match its declared file extension.",
        )


def _validate_structured_measurements(raw_json: Optional[str]) -> Optional[list[dict[str, Any]]]:
    if not raw_json or not raw_json.strip():
        return None
    try:
        data = json.loads(raw_json)
    except Exception as exc:
        raise HTTPException(status_code=400, detail="structuredMeasurementsJson must be valid JSON.") from exc
    if not isinstance(data, list) or len(data) > 50:
        raise HTTPException(status_code=400, detail="structuredMeasurementsJson must be a list (<=50 items).")
    cleaned: list[dict[str, Any]] = []
    for item in data:
        if not isinstance(item, dict) or not item.get("name") or item.get("value") in (None, ""):
            raise HTTPException(status_code=400, detail="Each structured measurement requires name and value.")
        cleaned.append(
            {
                "name": str(item["name"]).strip()[:120],
                "value": str(item["value"]).strip()[:64],
                "unit": str(item.get("unit") or "").strip()[:32],
                "refRange": str(item.get("refRange") or "").strip()[:120],
                "flag": str(item.get("flag") or "unspecified").strip()[:24],
                "provenance": "STRUCTURED_FIELD",
            }
        )
    return cleaned


def _owner_label(b: DiagnosticBooking) -> str:
    return {
        "booked": f"{b.lab_name} (Awaiting acceptance)",
        "technician_assigned": f"{b.lab_name} (Collection pending)",
        "sample_collected": f"{b.lab_name} (Preparing lab analysis)",
        "sample_rejected": f"{b.lab_name} (Recollection required)",
        "processing": f"{b.lab_name} (Lab processing)",
        "report_ready": f"{b.lab_name} (Released)" if b.source_verified else "Unverified legacy record",
        "rejected": f"{b.lab_name} (Declined)",
        "cancelled": "Cancelled by patient",
    }.get(b.status, b.lab_name)


def serialize_booking_full(db: Session, b: DiagnosticBooking, *, include_otp: bool = False) -> dict[str, Any]:
    versions = (
        db.query(DiagnosticReportVersion)
        .filter(DiagnosticReportVersion.booking_id == b.id)
        .order_by(DiagnosticReportVersion.version_number.desc())
        .all()
    )
    events = (
        db.query(WorkflowEvent)
        .filter(WorkflowEvent.aggregate_type == "diagnostic_booking", WorkflowEvent.aggregate_id == b.id)
        .order_by(WorkflowEvent.sequence.asc())
        .all()
    )
    current_ver = next((v for v in versions if v.is_current), None)
    try:
        tests = json.loads(b.tests_json or "[]")
    except Exception:
        tests = []
    try:
        summary = json.loads(b.report_summary_json or "[]") if b.report_summary_json else []
    except Exception:
        summary = []
    return {
        "id": b.id,
        "bookingCode": b.booking_code,
        "familyMemberId": b.family_member_id,
        "patientName": b.patient_name,
        "labId": b.lab_id,
        "labName": b.lab_name,
        "tenantId": b.tenant_id or default_facility_tenant("LAB", b.lab_id),
        "bookingType": b.booking_type,
        "tests": tests,
        "orderedByDoctor": b.ordered_by_doctor or "",
        "linkedAppointmentId": b.linked_appointment_id,
        "scheduledDate": b.scheduled_date,
        "slotTime": b.slot_time,
        "collectionAddress": b.collection_address or "",
        "technicianName": b.technician_name,
        "technicianPhone": b.technician_phone,
        "assignedTechUserId": b.assigned_tech_user_id,
        "verificationOtp": b.verification_otp if include_otp else None,
        "specimenRef": b.specimen_ref,
        "accessionNumber": b.accession_number,
        "rejectionReason": b.rejection_reason,
        "status": b.status,
        "version": int(b.version or 1),
        "nextOwner": _owner_label(b),
        "totalInr": round(b.total_inr, 2),
        "sourceVerified": bool(b.source_verified),
        "legacyUnverified": bool(b.legacy_unverified),
        "currentReportVersion": int(b.current_report_version or 0),
        "reportRecordId": current_ver.document_id if current_ver else b.report_record_id,
        "reportDownloadPath": (
            f"/api/v1/medical-documents/{current_ver.document_id}/download" if current_ver else None
        ),
        "reportSummary": summary,
        "reportSynced": bool(b.report_synced),
        "reportVersions": [
            {
                "id": v.id,
                "versionNumber": v.version_number,
                "documentId": v.document_id,
                "downloadPath": f"/api/v1/medical-documents/{v.document_id}/download",
                "isCurrent": bool(v.is_current),
                "supersedesVersionId": v.supersedes_version_id,
                "correctionReason": v.correction_reason,
                "specimenRef": v.specimen_ref,
                "accessionNumber": v.accession_number,
                "checksumSha256": v.checksum_sha256,
                "provenanceType": v.provenance_type,
                "clinicalSigned": bool(v.clinical_signed),
                "evidenceRef": v.evidence_ref,
                "releasedByUserId": v.released_by_user_id,
                "releasedAt": v.released_at.isoformat() if v.released_at else None,
            }
            for v in versions
        ],
        "events": [
            {
                "eventId": e.event_id,
                "sequence": e.sequence,
                "action": e.action,
                "previousState": e.previous_state,
                "nextState": e.next_state,
                "version": e.version,
                "actorRole": e.actor_role,
                "organizationId": e.organization_id,
                "evidenceRef": e.evidence_ref,
                "correlationId": e.correlation_id,
                "occurredAt": e.occurred_at.isoformat() if e.occurred_at else None,
            }
            for e in events
        ],
        "createdAt": b.created_at.isoformat() if b.created_at else None,
        "updatedAt": b.updated_at.isoformat() if b.updated_at else None,
    }


def list_lab_staff_queue(db: Session, user: AuthPrincipal, *, status_filter: Optional[str] = "all") -> dict[str, Any]:
    assignments = list_active_facility_assignments(db, user, "LAB")
    if not assignments:
        raise HTTPException(status_code=403, detail="No active laboratory assignment found.")
    lab_ids = [a.facility_id for a in assignments]
    q = db.query(DiagnosticBooking).filter(DiagnosticBooking.lab_id.in_(lab_ids))
    if status_filter and status_filter != "all":
        if status_filter == "active":
            q = q.filter(DiagnosticBooking.status.notin_(("report_ready", "cancelled", "rejected")))
        else:
            q = q.filter(DiagnosticBooking.status == status_filter)
    rows = q.order_by(DiagnosticBooking.created_at.desc()).limit(100).all()
    return {
        "assignedLabs": [
            {"facilityId": a.facility_id, "tenantId": a.tenant_id, "capabilities": json.loads(a.capabilities_json or "[]")}
            for a in assignments
        ],
        "bookings": [serialize_booking_full(db, r, include_otp=False) for r in rows],
    }


def _get_booking_or_404(db: Session, booking_id: str) -> DiagnosticBooking:
    booking = db.get(DiagnosticBooking, booking_id)
    if not booking:
        raise HTTPException(status_code=404, detail="Diagnostic booking not found.")
    return booking


def _check_version_and_state(
    booking: DiagnosticBooking,
    expected_version: int,
    allowed_states: tuple[str, ...],
    correlation_id: str,
) -> None:
    if int(booking.version or 1) != expected_version:
        raise_version_conflict(int(booking.version or 1), correlation_id)
    if booking.status not in allowed_states:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "INVALID_TRANSITION",
                "retryable": False,
                "correlation_id": correlation_id,
                "current_version": int(booking.version or 1),
                "message": f"Cannot perform this action while booking is {booking.status}.",
            },
        )


def lab_accept_and_assign(
    db: Session,
    user: AuthPrincipal,
    booking_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    technician_user_id: Optional[str],
    technician_name: str,
    technician_phone: Optional[str],
    evidence_ref: str,
) -> dict[str, Any]:
    booking = _get_booking_or_404(db, booking_id)
    assignment = require_facility_assignment(
        db, user, facility_type="LAB", facility_id=booking.lab_id,
        required_capability="LAB_ASSIGN_TECH", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    payload_digest = canonical_digest({
        "expectedVersion": expected_version, "technicianUserId": technician_user_id,
        "technicianName": technician_name, "evidenceRef": evidence_ref,
    })
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="lab_accept_assign",
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    _check_version_and_state(booking, expected_version, ("booked", "sample_rejected"), ctx.correlation_id)

    prev = booking.status
    now = utcnow()
    updated = (
        db.query(DiagnosticBooking)
        .filter(DiagnosticBooking.id == booking.id, DiagnosticBooking.version == expected_version)
        .update(
            {
                DiagnosticBooking.status: "technician_assigned",
                DiagnosticBooking.version: expected_version + 1,
                DiagnosticBooking.tenant_id: assignment.tenant_id,
                DiagnosticBooking.assigned_tech_user_id: technician_user_id or user.sub,
                DiagnosticBooking.technician_name: technician_name.strip(),
                DiagnosticBooking.technician_phone: (technician_phone or "").strip() or None,
                DiagnosticBooking.rejection_reason: None,
                DiagnosticBooking.last_actor_user_id: user.sub,
                DiagnosticBooking.last_correlation_id: ctx.correlation_id,
                DiagnosticBooking.updated_at: now,
            },
            synchronize_session=False,
        )
    )
    if not updated:
        raise_version_conflict(int(booking.version or 1), ctx.correlation_id)

    db.refresh(booking)
    append_event_and_outbox(
        db, tenant_id=assignment.tenant_id, aggregate_type="diagnostic_booking", aggregate_id=booking.id,
        action="LAB_RECOLLECT_ASSIGNED" if prev == "sample_rejected" else "LAB_ACCEPT_ASSIGNED",
        previous_state=prev, next_state="technician_assigned", version=booking.version,
        actor=user, organization_id=booking.lab_id, correlation_id=ctx.correlation_id, evidence_ref=evidence_ref,
    )
    body = serialize_booking_full(db, booking, include_otp=False)
    save_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="lab_accept_assign",
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        status_code=200, response_body=body,
    )
    db.commit()
    return body


def lab_reject_booking(
    db: Session,
    user: AuthPrincipal,
    booking_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    reason: str,
) -> dict[str, Any]:
    booking = _get_booking_or_404(db, booking_id)
    assignment = require_facility_assignment(
        db, user, facility_type="LAB", facility_id=booking.lab_id,
        required_capability="LAB_REJECT", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    payload_digest = canonical_digest({"expectedVersion": expected_version, "reason": reason})
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="lab_reject",
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    _check_version_and_state(booking, expected_version, ("booked", "technician_assigned"), ctx.correlation_id)
    prev = booking.status
    updated = (
        db.query(DiagnosticBooking)
        .filter(DiagnosticBooking.id == booking.id, DiagnosticBooking.version == expected_version)
        .update(
            {
                DiagnosticBooking.status: "rejected",
                DiagnosticBooking.version: expected_version + 1,
                DiagnosticBooking.rejection_reason: reason.strip()[:500],
                DiagnosticBooking.last_actor_user_id: user.sub,
                DiagnosticBooking.last_correlation_id: ctx.correlation_id,
                DiagnosticBooking.updated_at: utcnow(),
            },
            synchronize_session=False,
        )
    )
    if not updated:
        raise_version_conflict(int(booking.version or 1), ctx.correlation_id)
    db.refresh(booking)
    append_event_and_outbox(
        db, tenant_id=assignment.tenant_id, aggregate_type="diagnostic_booking", aggregate_id=booking.id,
        action="LAB_REJECTED", previous_state=prev, next_state="rejected", version=booking.version,
        actor=user, organization_id=booking.lab_id, correlation_id=ctx.correlation_id,
        summary={"reasonCode": "LAB_DECLINED"},
    )
    body = serialize_booking_full(db, booking, include_otp=False)
    save_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="lab_reject",
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        status_code=200, response_body=body,
    )
    db.commit()
    return body


def lab_collect_sample(
    db: Session,
    user: AuthPrincipal,
    booking_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    verification_otp: str,
    specimen_ref: str,
    accession_number: str,
    evidence_ref: str,
) -> dict[str, Any]:
    booking = _get_booking_or_404(db, booking_id)
    assignment = require_facility_assignment(
        db, user, facility_type="LAB", facility_id=booking.lab_id,
        required_capability="LAB_COLLECT", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    payload_digest = canonical_digest({
        "expectedVersion": expected_version, "specimenRef": specimen_ref,
        "accessionNumber": accession_number, "evidenceRef": evidence_ref,
    })
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="lab_collect",
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    _check_version_and_state(booking, expected_version, ("technician_assigned",), ctx.correlation_id)
    if not secrets.compare_digest(str(booking.verification_otp or ""), str(verification_otp or "").strip()):
        raise HTTPException(status_code=403, detail="Collection OTP mismatch.")

    updated = (
        db.query(DiagnosticBooking)
        .filter(DiagnosticBooking.id == booking.id, DiagnosticBooking.version == expected_version)
        .update(
            {
                DiagnosticBooking.status: "sample_collected",
                DiagnosticBooking.version: expected_version + 1,
                DiagnosticBooking.specimen_ref: specimen_ref.strip()[:120],
                DiagnosticBooking.accession_number: accession_number.strip()[:120],
                DiagnosticBooking.last_actor_user_id: user.sub,
                DiagnosticBooking.last_correlation_id: ctx.correlation_id,
                DiagnosticBooking.updated_at: utcnow(),
            },
            synchronize_session=False,
        )
    )
    if not updated:
        raise_version_conflict(int(booking.version or 1), ctx.correlation_id)
    db.refresh(booking)
    append_event_and_outbox(
        db, tenant_id=assignment.tenant_id, aggregate_type="diagnostic_booking", aggregate_id=booking.id,
        action="LAB_SAMPLE_COLLECTED", previous_state="technician_assigned", next_state="sample_collected",
        version=booking.version, actor=user, organization_id=booking.lab_id,
        correlation_id=ctx.correlation_id, evidence_ref=evidence_ref,
    )
    body = serialize_booking_full(db, booking, include_otp=False)
    save_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="lab_collect",
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        status_code=200, response_body=body,
    )
    db.commit()
    return body


def lab_reject_sample(
    db: Session,
    user: AuthPrincipal,
    booking_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    reason: str,
    evidence_ref: str,
) -> dict[str, Any]:
    booking = _get_booking_or_404(db, booking_id)
    assignment = require_facility_assignment(
        db, user, facility_type="LAB", facility_id=booking.lab_id,
        required_capability="LAB_COLLECT", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    payload_digest = canonical_digest({"expectedVersion": expected_version, "reason": reason, "evidenceRef": evidence_ref})
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="lab_reject_sample",
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    _check_version_and_state(booking, expected_version, ("technician_assigned", "sample_collected"), ctx.correlation_id)
    prev = booking.status
    updated = (
        db.query(DiagnosticBooking)
        .filter(DiagnosticBooking.id == booking.id, DiagnosticBooking.version == expected_version)
        .update(
            {
                DiagnosticBooking.status: "sample_rejected",
                DiagnosticBooking.version: expected_version + 1,
                DiagnosticBooking.rejection_reason: reason.strip()[:500],
                DiagnosticBooking.last_actor_user_id: user.sub,
                DiagnosticBooking.last_correlation_id: ctx.correlation_id,
                DiagnosticBooking.updated_at: utcnow(),
            },
            synchronize_session=False,
        )
    )
    if not updated:
        raise_version_conflict(int(booking.version or 1), ctx.correlation_id)
    db.refresh(booking)
    append_event_and_outbox(
        db, tenant_id=assignment.tenant_id, aggregate_type="diagnostic_booking", aggregate_id=booking.id,
        action="LAB_SAMPLE_REJECTED", previous_state=prev, next_state="sample_rejected",
        version=booking.version, actor=user, organization_id=booking.lab_id,
        correlation_id=ctx.correlation_id, evidence_ref=evidence_ref,
    )
    body = serialize_booking_full(db, booking, include_otp=False)
    save_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="lab_reject_sample",
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        status_code=200, response_body=body,
    )
    db.commit()
    return body


def lab_start_processing(
    db: Session,
    user: AuthPrincipal,
    booking_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    evidence_ref: str,
) -> dict[str, Any]:
    booking = _get_booking_or_404(db, booking_id)
    assignment = require_facility_assignment(
        db, user, facility_type="LAB", facility_id=booking.lab_id,
        required_capability="LAB_PROCESS", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    payload_digest = canonical_digest({"expectedVersion": expected_version, "evidenceRef": evidence_ref})
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="lab_process",
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    _check_version_and_state(booking, expected_version, ("sample_collected",), ctx.correlation_id)
    updated = (
        db.query(DiagnosticBooking)
        .filter(DiagnosticBooking.id == booking.id, DiagnosticBooking.version == expected_version)
        .update(
            {
                DiagnosticBooking.status: "processing",
                DiagnosticBooking.version: expected_version + 1,
                DiagnosticBooking.last_actor_user_id: user.sub,
                DiagnosticBooking.last_correlation_id: ctx.correlation_id,
                DiagnosticBooking.updated_at: utcnow(),
            },
            synchronize_session=False,
        )
    )
    if not updated:
        raise_version_conflict(int(booking.version or 1), ctx.correlation_id)
    db.refresh(booking)
    append_event_and_outbox(
        db, tenant_id=assignment.tenant_id, aggregate_type="diagnostic_booking", aggregate_id=booking.id,
        action="LAB_PROCESSING_STARTED", previous_state="sample_collected", next_state="processing",
        version=booking.version, actor=user, organization_id=booking.lab_id,
        correlation_id=ctx.correlation_id, evidence_ref=evidence_ref,
    )
    body = serialize_booking_full(db, booking, include_otp=False)
    save_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="lab_process",
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        status_code=200, response_body=body,
    )
    db.commit()
    return body


async def lab_release_or_correct_report(
    db: Session,
    user: AuthPrincipal,
    booking_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    specimen_ref: str,
    accession_number: str,
    evidence_ref: str,
    file: UploadFile,
    structured_measurements_json: Optional[str] = None,
    correction_reason: Optional[str] = None,
    is_correction: bool = False,
) -> dict[str, Any]:
    allowed = ("report_ready",) if is_correction else ("processing",)
    booking = _get_booking_or_404(db, booking_id)
    cap = "LAB_CORRECT" if is_correction else "LAB_RELEASE"
    assignment = require_facility_assignment(
        db, user, facility_type="LAB", facility_id=booking.lab_id,
        required_capability=cap, supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    if is_correction and not (correction_reason or "").strip():
        raise HTTPException(status_code=400, detail="Correction reason is required.")
    if booking.specimen_ref and specimen_ref.strip() != booking.specimen_ref:
        raise HTTPException(status_code=400, detail="Specimen reference does not match collected specimen.")
    if booking.accession_number and accession_number.strip() != booking.accession_number:
        raise HTTPException(status_code=400, detail="Accession number does not match collected specimen.")

    content = await file.read()
    raw_name = Path(file.filename or "lab_report.pdf").name
    ext = Path(raw_name).suffix.lower()
    settings = get_settings()
    _validate_lab_artifact(ext, content, settings.max_upload_bytes)
    checksum = hashlib.sha256(content).hexdigest()
    structured = _validate_structured_measurements(structured_measurements_json)

    command = "lab_correct_report" if is_correction else "lab_release_report"
    payload_digest = canonical_digest({
        "expectedVersion": expected_version,
        "specimenRef": specimen_ref.strip(),
        "accessionNumber": accession_number.strip(),
        "checksum": checksum,
        "evidenceRef": evidence_ref.strip(),
        "correctionReason": (correction_reason or "").strip(),
        "structured": structured,
    })
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command=command,
        resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    _check_version_and_state(booking, expected_version, allowed, ctx.correlation_id)

    # Resolve target patient_id strictly from booking owner
    from app.models.domain import User
    owner_user = db.get(User, booking.user_id)
    if not owner_user or not owner_user.linked_patient_id:
        raise HTTPException(status_code=409, detail="Booking owner has no linked patient record.")

    safe_stem = re.sub(r"[^a-zA-Z0-9_-]", "_", Path(raw_name).stem)[:40] or "lab_report"
    storage_key = f"{owner_user.linked_patient_id}_{secrets.token_hex(6)}_{safe_stem}{ext}"
    upload_root = Path(settings.upload_dir)
    upload_root.mkdir(parents=True, exist_ok=True)
    target_path = upload_root / storage_key
    target_path.write_bytes(encrypt_bytes(content))

    try:
        prev_ver = (
            db.query(DiagnosticReportVersion)
            .filter(DiagnosticReportVersion.booking_id == booking.id, DiagnosticReportVersion.is_current.is_(True))
            .first()
        )
        next_ver_num = int(booking.current_report_version or 0) + 1
        now = utcnow()
        lab = db.get(DiagnosticLab, booking.lab_id)
        mime = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}[ext]
        doc = MedicalDocument(
            id=create_id("doc"),
            patient_id=owner_user.linked_patient_id,
            uploaded_by_user_id=user.sub,
            title=f"Lab Report · {booking.booking_code} (v{next_ver_num})",
            category="Lab Report",
            document_date=now.strftime("%Y-%m-%d"),
            hospital_or_doctor=f"{booking.lab_name} ({lab.nabl_cert_number if lab else 'Lab'})",
            notes=(
                f"Source: Verified lab artifact v{next_ver_num}. Specimen: {specimen_ref.strip()}."
                + (f" Correction reason: {correction_reason.strip()}." if is_correction and correction_reason else "")
                + " Upload/checksum does not constitute external clinical signature."
            ),
            file_name=raw_name,
            mime_type=mime,
            size_bytes=len(content),
            storage_key=storage_key,
            source_type="VERIFIED_LAB_ARTIFACT",
            source_facility_id=booking.lab_id,
            version_number=next_ver_num,
            supersedes_document_id=prev_ver.document_id if prev_ver else None,
            correction_reason=(correction_reason or "").strip() or None,
            is_current=True,
            checksum_sha256=checksum,
            legacy_unverified=False,
        )
        db.add(doc)
        db.flush()

        if prev_ver:
            prev_ver.is_current = False
            old_doc = db.get(MedicalDocument, prev_ver.document_id)
            if old_doc:
                old_doc.is_current = False

        rv = DiagnosticReportVersion(
            id=create_id("drver"),
            booking_id=booking.id,
            lab_id=booking.lab_id,
            tenant_id=assignment.tenant_id,
            document_id=doc.id,
            version_number=next_ver_num,
            supersedes_version_id=prev_ver.id if prev_ver else None,
            correction_reason=(correction_reason or "").strip() or None,
            is_current=True,
            specimen_ref=specimen_ref.strip()[:120],
            accession_number=accession_number.strip()[:120],
            checksum_sha256=checksum,
            provenance_type="VERIFIED_LAB_ARTIFACT",
            structured_measurements_json=json.dumps(structured) if structured is not None else None,
            # Never equate upload or checksum with a clinical signature.
            clinical_signed=False,
            evidence_ref=evidence_ref.strip()[:191],
            released_by_user_id=user.sub,
            released_at=now,
        )
        db.add(rv)
        db.flush()

        prev_status = booking.status
        updated = (
            db.query(DiagnosticBooking)
            .filter(DiagnosticBooking.id == booking.id, DiagnosticBooking.version == expected_version)
            .update(
                {
                    DiagnosticBooking.status: "report_ready",
                    DiagnosticBooking.version: expected_version + 1,
                    DiagnosticBooking.report_record_id: doc.id,
                    DiagnosticBooking.report_summary_json: json.dumps(structured or []),
                    DiagnosticBooking.report_synced: True,
                    DiagnosticBooking.source_verified: True,
                    DiagnosticBooking.current_report_version: next_ver_num,
                    DiagnosticBooking.last_actor_user_id: user.sub,
                    DiagnosticBooking.last_correlation_id: ctx.correlation_id,
                    DiagnosticBooking.updated_at: now,
                },
                synchronize_session=False,
            )
        )
        if not updated:
            target_path.unlink(missing_ok=True)
            db.rollback()
            raise_version_conflict(int(booking.version or 1), ctx.correlation_id)

        db.refresh(booking)
        append_event_and_outbox(
            db,
            tenant_id=assignment.tenant_id,
            aggregate_type="diagnostic_booking",
            aggregate_id=booking.id,
            action="LAB_REPORT_CORRECTED" if is_correction else "LAB_REPORT_RELEASED",
            previous_state=prev_status,
            next_state="report_ready",
            version=booking.version,
            actor=user,
            organization_id=booking.lab_id,
            correlation_id=ctx.correlation_id,
            evidence_ref=evidence_ref.strip(),
            summary={"versionNumber": next_ver_num, "checksumSha256": checksum[:16]},
            outbox_topic="diagnostics.report.corrected.v1" if is_correction else "diagnostics.report.released.v1",
            payload_ref=rv.id,
        )
        body = serialize_booking_full(db, booking, include_otp=False)
        save_idempotency(
            db, actor_id=user.sub, tenant_id=assignment.tenant_id, command=command,
            resource_id=booking_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
            status_code=200, response_body=body,
        )
        db.commit()
        return body
    except HTTPException:
        target_path.unlink(missing_ok=True)
        db.rollback()
        raise
    except Exception:
        target_path.unlink(missing_ok=True)
        db.rollback()
        raise
