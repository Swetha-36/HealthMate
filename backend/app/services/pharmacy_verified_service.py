"""Pass 5 verified pharmacy staff actions, sole-writer inventory ledger, and line fulfillment."""
import json
from typing import Any, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.dependencies import AuthPrincipal
from app.models.care_workflows import (
    PharmacyFulfillmentLine,
    PharmacyInventoryLedger,
    WorkflowEvent,
)
from app.models.domain import MedicalDocument
from app.models.pharmacy import PharmacyOrder, PharmacyPartner
from app.services.care_workflow_core import (
    MutationContext,
    append_event_and_outbox,
    canonical_digest,
    check_idempotency,
    default_facility_tenant,
    get_delivery_adapter,
    list_active_facility_assignments,
    raise_version_conflict,
    require_facility_assignment,
    save_idempotency,
    utcnow,
)
from app.services.serializers import create_id


def medicine_ledger_key(name: str, dosage: Optional[str]) -> str:
    return f"{(name or '').strip().lower()}|{(dosage or '').strip().lower()}"[:191]


def ensure_fulfillment_lines(db: Session, order: PharmacyOrder) -> list[PharmacyFulfillmentLine]:
    existing = (
        db.query(PharmacyFulfillmentLine)
        .filter(PharmacyFulfillmentLine.order_id == order.id)
        .all()
    )
    existing_by_item = {ln.order_item_id: ln for ln in existing}
    created = False
    for it in order.items or []:
        if it.id in existing_by_item:
            continue
        ln = PharmacyFulfillmentLine(
            id=create_id("rxln"),
            order_id=order.id,
            order_item_id=it.id,
            medicine_id=it.medicine_id,
            ordered_packs=int(it.pack_quantity),
            units_per_pack=int(it.units_per_pack),
            prescription_document_id=order.prescription_record_id if it.rx_required else None,
            prescription_version=order.prescription_version if it.rx_required else None,
        )
        db.add(ln)
        existing.append(ln)
        created = True
    if created:
        db.flush()
    return existing


def _owner_label(o: PharmacyOrder) -> str:
    return {
        "placed": f"{o.pharmacy_name} (Awaiting pharmacist review)",
        "pharmacist_verified": f"{o.pharmacy_name} (Preparing & packing)",
        "packed": f"{o.pharmacy_name} (Awaiting dispatch)",
        "out_for_delivery": f"{o.pharmacy_name} (In transit — awaiting verified delivery)",
        "delivered": "Review received quantities" if o.has_reconciliation_issue else (
            "Delivered (verified)" if o.delivery_evidence_ref else "Unverified legacy delivery"
        ),
        "rejected": f"{o.pharmacy_name} (Declined)",
        "cancelled": "Cancelled by patient",
    }.get(o.status, o.pharmacy_name)


def serialize_order_full(db: Session, order: PharmacyOrder, *, timeline_steps: list[dict[str, Any]]) -> dict[str, Any]:
    partner = db.get(PharmacyPartner, order.pharmacy_id)
    lines = ensure_fulfillment_lines(db, order)
    lines_by_item = {ln.order_item_id: ln for ln in lines}
    events = (
        db.query(WorkflowEvent)
        .filter(WorkflowEvent.aggregate_type == "pharmacy_order", WorkflowEvent.aggregate_id == order.id)
        .order_by(WorkflowEvent.sequence.asc())
        .all()
    )
    return {
        "id": order.id,
        "orderNumber": order.order_number,
        "userId": order.user_id,
        "patientScope": order.patient_scope,
        "familyMemberId": order.family_member_id,
        "recipientName": order.recipient_name,
        "deliveryCity": order.delivery_city,
        "deliveryAddress": order.delivery_address,
        "recipientPhone": order.recipient_phone,
        "pharmacyId": order.pharmacy_id,
        "pharmacyName": order.pharmacy_name,
        "pharmacyLicense": partner.license_number if partner else None,
        "pharmacyPhone": partner.phone if partner else None,
        "tenantId": order.tenant_id or default_facility_tenant("PHARMACY", order.pharmacy_id),
        "prescriptionRecordId": order.prescription_record_id,
        "prescriptionVersion": order.prescription_version,
        "prescriptionAttachmentUri": order.prescription_attachment_uri,
        "pharmacistCallbackRequested": bool(order.pharmacist_callback_requested),
        "status": order.status,
        "version": int(order.version or 1),
        "nextOwner": _owner_label(order),
        "rejectionReason": order.rejection_reason,
        "paymentMethod": order.payment_method,
        "subtotalInr": round(order.subtotal_inr, 2),
        "deliveryFeeInr": round(order.delivery_fee_inr, 2),
        "discountInr": round(order.discount_inr, 2),
        "totalInr": round(order.total_inr, 2),
        "etaMinutes": order.eta_minutes if order.status == "out_for_delivery" and order.dispatch_evidence_ref else None,
        "courierName": order.courier_name,
        "courierPhone": order.courier_phone,
        "packEvidenceRef": order.pack_evidence_ref,
        "dispatchEvidenceRef": order.dispatch_evidence_ref,
        "deliveryEvidenceRef": order.delivery_evidence_ref,
        "deliveryAdapter": order.delivery_adapter,
        "deliveryVerifiedAt": order.delivery_verified_at.isoformat() if order.delivery_verified_at else None,
        "stockRestocked": bool(order.stock_restocked),
        "hasReconciliationIssue": bool(order.has_reconciliation_issue),
        "legacyUnverified": bool(order.legacy_unverified),
        "invoiceRecordId": order.invoice_record_id,
        "invoiceAvailable": bool(order.invoice_record_id and order.invoice_evidence_ref),
        "isRecurring": bool(order.is_recurring),
        "recurringIntervalDays": order.recurring_interval_days,
        "notes": order.notes or "",
        "createdAt": order.created_at.isoformat() if order.created_at else None,
        "updatedAt": order.updated_at.isoformat() if order.updated_at else None,
        "deliveredAt": order.delivered_at.isoformat() if order.delivered_at else None,
        "items": [
            {
                "id": it.id,
                "medicineId": it.medicine_id,
                "medicineName": it.medicine_name,
                "dosage": it.dosage or "",
                "rxRequired": bool(it.rx_required),
                "packQuantity": it.pack_quantity,
                "unitsPerPack": it.units_per_pack,
                "unitPriceInr": round(it.unit_price_inr, 2),
                "lineTotalInr": round(it.line_total_inr, 2),
            }
            for it in (order.items or [])
        ],
        "fulfillmentLines": [
            {
                "id": ln.id,
                "orderItemId": ln.order_item_id,
                "medicineId": ln.medicine_id,
                "orderedPacks": ln.ordered_packs,
                "unitsPerPack": ln.units_per_pack,
                "verifiedPacks": ln.verified_packs,
                "packedPacks": ln.packed_packs,
                "dispatchedPacks": ln.dispatched_packs,
                "deliveredPacks": ln.delivered_packs,
                "receivedUnits": ln.received_units,
                "appliedToBalance": bool(ln.applied_to_balance),
                "discrepancyStatus": ln.discrepancy_status,
                "discrepancyNote": ln.discrepancy_note,
                "prescriptionDocumentId": ln.prescription_document_id,
                "prescriptionVersion": ln.prescription_version,
            }
            for ln in (lines_by_item[it.id] for it in (order.items or []) if it.id in lines_by_item)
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
        "timelineSteps": timeline_steps,
    }


def list_pharmacy_staff_queue(db: Session, user: AuthPrincipal, *, status_filter: Optional[str] = "all") -> dict[str, Any]:
    from app.services.pharmacy_service import _timeline_steps

    assignments = list_active_facility_assignments(db, user, "PHARMACY")
    if not assignments:
        raise HTTPException(status_code=403, detail="No active pharmacy assignment found.")
    pharmacy_ids = [a.facility_id for a in assignments]
    q = db.query(PharmacyOrder).filter(PharmacyOrder.pharmacy_id.in_(pharmacy_ids))
    if status_filter and status_filter != "all":
        if status_filter == "active":
            q = q.filter(PharmacyOrder.status.notin_(("delivered", "cancelled", "rejected")))
        else:
            q = q.filter(PharmacyOrder.status == status_filter)
    rows = q.order_by(PharmacyOrder.created_at.desc()).limit(100).all()
    return {
        "assignedPharmacies": [
            {"facilityId": a.facility_id, "tenantId": a.tenant_id, "capabilities": json.loads(a.capabilities_json or "[]")}
            for a in assignments
        ],
        "orders": [serialize_order_full(db, r, timeline_steps=_timeline_steps(r)) for r in rows],
    }


def _get_order_or_404(db: Session, order_id: str) -> PharmacyOrder:
    order = db.get(PharmacyOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Pharmacy order not found.")
    return order


def _check_order_version_and_state(
    order: PharmacyOrder,
    expected_version: int,
    allowed_states: tuple[str, ...],
    correlation_id: str,
) -> None:
    if int(order.version or 1) != expected_version:
        raise_version_conflict(int(order.version or 1), correlation_id)
    if order.status not in allowed_states:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "INVALID_TRANSITION",
                "retryable": False,
                "correlation_id": correlation_id,
                "current_version": int(order.version or 1),
                "message": f"Cannot perform this action while order is {order.status}.",
            },
        )


def _validate_rx_binding(db: Session, order: PharmacyOrder) -> None:
    has_rx_item = any(bool(it.rx_required) for it in (order.items or []))
    if not has_rx_item:
        return
    if order.prescription_record_id:
        doc = db.get(MedicalDocument, order.prescription_record_id)
        if not doc or doc.deleted_at is not None or not doc.is_current:
            raise HTTPException(
                status_code=409,
                detail="Bound prescription record is missing, deleted, or superseded.",
            )
        if order.prescription_version and int(doc.version_number or 1) != int(order.prescription_version):
            raise HTTPException(
                status_code=409,
                detail="Bound prescription version has been superseded. Re-verify with current prescription.",
            )
    elif not order.pharmacist_callback_requested:
        raise HTTPException(status_code=409, detail="Rx-bound order lacks valid prescription binding.")


def set_pharmacy_inventory_on_hand(
    db: Session,
    user: AuthPrincipal,
    *,
    pharmacy_id: str,
    medicine_name: str,
    dosage: Optional[str],
    on_hand: int,
    ctx: MutationContext,
) -> dict[str, Any]:
    require_facility_assignment(
        db, user, facility_type="PHARMACY", facility_id=pharmacy_id,
        required_capability="PHARMACY_VERIFY", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    if on_hand < 0:
        raise HTTPException(status_code=400, detail="on_hand cannot be negative.")
    key = medicine_ledger_key(medicine_name, dosage)
    row = (
        db.query(PharmacyInventoryLedger)
        .filter(PharmacyInventoryLedger.pharmacy_id == pharmacy_id, PharmacyInventoryLedger.medicine_key == key)
        .first()
    )
    if row:
        if on_hand < row.reserved:
            raise HTTPException(status_code=409, detail="Cannot reduce on_hand below reserved packs.")
        row.on_hand = on_hand
        row.version = int(row.version or 1) + 1
        row.updated_at = utcnow()
    else:
        row = PharmacyInventoryLedger(
            id=create_id("rxled"),
            pharmacy_id=pharmacy_id,
            medicine_key=key,
            on_hand=on_hand,
            reserved=0,
            version=1,
            updated_at=utcnow(),
        )
        db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "pharmacyId": row.pharmacy_id,
        "medicineKey": row.medicine_key,
        "onHand": row.on_hand,
        "reserved": row.reserved,
        "available": row.on_hand - row.reserved,
        "version": row.version,
    }


def _release_order_reservations(db: Session, order: PharmacyOrder) -> None:
    lines = ensure_fulfillment_lines(db, order)
    items_by_id = {it.id: it for it in (order.items or [])}
    for line in lines:
        if line.verified_packs <= 0:
            continue
        item = items_by_id.get(line.order_item_id)
        if not item:
            continue
        key = medicine_ledger_key(item.medicine_name, item.dosage)
        ledger = (
            db.query(PharmacyInventoryLedger)
            .filter(PharmacyInventoryLedger.pharmacy_id == order.pharmacy_id, PharmacyInventoryLedger.medicine_key == key)
            .first()
        )
        if ledger:
            release_qty = max(0, int(line.verified_packs) - int(line.delivered_packs))
            ledger.reserved = max(0, int(ledger.reserved) - release_qty)
            ledger.version = int(ledger.version or 1) + 1
            ledger.updated_at = utcnow()


def pharmacy_verify_order(
    db: Session,
    user: AuthPrincipal,
    order_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    evidence_ref: str,
    line_quantities: Optional[dict[str, int]] = None,
) -> dict[str, Any]:
    from app.services.pharmacy_service import _timeline_steps

    order = _get_order_or_404(db, order_id)
    assignment = require_facility_assignment(
        db, user, facility_type="PHARMACY", facility_id=order.pharmacy_id,
        required_capability="PHARMACY_VERIFY", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    payload_digest = canonical_digest({
        "expectedVersion": expected_version, "evidenceRef": evidence_ref, "lineQuantities": line_quantities or {},
    })
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="pharmacy_verify",
        resource_id=order_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    _check_order_version_and_state(order, expected_version, ("placed",), ctx.correlation_id)

    _validate_rx_binding(db, order)
    lines = ensure_fulfillment_lines(db, order)
    items_by_id = {it.id: it for it in (order.items or [])}
    has_short = False

    for line in lines:
        item = items_by_id[line.order_item_id]
        req_qty = int(line.ordered_packs)
        qty = int((line_quantities or {}).get(item.id, req_qty))
        if qty < 0 or qty > req_qty:
            raise HTTPException(status_code=400, detail="Verified quantity must be between 0 and ordered packs.")
        # Reserve inside sole-writer ledger whenever stock is tracked.
        key = medicine_ledger_key(item.medicine_name, item.dosage)
        ledger = (
            db.query(PharmacyInventoryLedger)
            .filter(PharmacyInventoryLedger.pharmacy_id == order.pharmacy_id, PharmacyInventoryLedger.medicine_key == key)
            .first()
        )
        if ledger and qty > 0:
            available = int(ledger.on_hand) - int(ledger.reserved)
            if qty > available:
                raise HTTPException(
                    status_code=409,
                    detail=f"Insufficient inventory for {item.medicine_name} (available={available}).",
                )
            ledger.reserved = int(ledger.reserved) + qty
            ledger.version = int(ledger.version or 1) + 1
            ledger.updated_at = utcnow()
        line.verified_packs = qty
        if qty < req_qty:
            line.discrepancy_status = "SHORT_SUPPLY"
            line.discrepancy_note = f"Verified {qty} of {req_qty} pack(s)."
            has_short = True
        line.updated_at = utcnow()

    now = utcnow()
    updated = (
        db.query(PharmacyOrder)
        .filter(PharmacyOrder.id == order.id, PharmacyOrder.version == expected_version)
        .update(
            {
                PharmacyOrder.status: "pharmacist_verified",
                PharmacyOrder.version: expected_version + 1,
                PharmacyOrder.tenant_id: assignment.tenant_id,
                PharmacyOrder.verified_by_user_id: user.sub,
                PharmacyOrder.verified_at: now,
                PharmacyOrder.has_reconciliation_issue: has_short,
                PharmacyOrder.updated_at: now,
            },
            synchronize_session=False,
        )
    )
    if not updated:
        raise_version_conflict(int(order.version or 1), ctx.correlation_id)

    db.refresh(order)
    append_event_and_outbox(
        db, tenant_id=assignment.tenant_id, aggregate_type="pharmacy_order", aggregate_id=order.id,
        action="PHARMACY_VERIFIED", previous_state="placed", next_state="pharmacist_verified",
        version=order.version, actor=user, organization_id=order.pharmacy_id,
        correlation_id=ctx.correlation_id, evidence_ref=evidence_ref,
        summary={"shortSupply": has_short},
    )
    body = serialize_order_full(db, order, timeline_steps=_timeline_steps(order))
    save_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="pharmacy_verify",
        resource_id=order_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        status_code=200, response_body=body,
    )
    db.commit()
    return body


def pharmacy_reject_order(
    db: Session,
    user: AuthPrincipal,
    order_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    reason: str,
) -> dict[str, Any]:
    from app.services.pharmacy_service import _timeline_steps

    order = _get_order_or_404(db, order_id)
    assignment = require_facility_assignment(
        db, user, facility_type="PHARMACY", facility_id=order.pharmacy_id,
        required_capability="PHARMACY_REJECT", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    payload_digest = canonical_digest({"expectedVersion": expected_version, "reason": reason})
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="pharmacy_reject",
        resource_id=order_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    _check_order_version_and_state(order, expected_version, ("placed", "pharmacist_verified"), ctx.correlation_id)
    prev = order.status
    _release_order_reservations(db, order)
    updated = (
        db.query(PharmacyOrder)
        .filter(PharmacyOrder.id == order.id, PharmacyOrder.version == expected_version)
        .update(
            {
                PharmacyOrder.status: "rejected",
                PharmacyOrder.version: expected_version + 1,
                PharmacyOrder.rejection_reason: reason.strip()[:500],
                PharmacyOrder.updated_at: utcnow(),
            },
            synchronize_session=False,
        )
    )
    if not updated:
        raise_version_conflict(int(order.version or 1), ctx.correlation_id)
    db.refresh(order)
    append_event_and_outbox(
        db, tenant_id=assignment.tenant_id, aggregate_type="pharmacy_order", aggregate_id=order.id,
        action="PHARMACY_REJECTED", previous_state=prev, next_state="rejected",
        version=order.version, actor=user, organization_id=order.pharmacy_id,
        correlation_id=ctx.correlation_id, summary={"reasonCode": "PHARMACY_DECLINED"},
    )
    body = serialize_order_full(db, order, timeline_steps=_timeline_steps(order))
    save_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="pharmacy_reject",
        resource_id=order_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        status_code=200, response_body=body,
    )
    db.commit()
    return body


def pharmacy_pack_order(
    db: Session,
    user: AuthPrincipal,
    order_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    evidence_ref: str,
    line_quantities: Optional[dict[str, int]] = None,
) -> dict[str, Any]:
    from app.services.pharmacy_service import _timeline_steps

    order = _get_order_or_404(db, order_id)
    assignment = require_facility_assignment(
        db, user, facility_type="PHARMACY", facility_id=order.pharmacy_id,
        required_capability="PHARMACY_PACK", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    payload_digest = canonical_digest({
        "expectedVersion": expected_version, "evidenceRef": evidence_ref, "lineQuantities": line_quantities or {},
    })
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="pharmacy_pack",
        resource_id=order_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    _check_order_version_and_state(order, expected_version, ("pharmacist_verified",), ctx.correlation_id)
    lines = ensure_fulfillment_lines(db, order)
    has_short = order.has_reconciliation_issue
    for line in lines:
        qty = int((line_quantities or {}).get(line.order_item_id, line.verified_packs))
        if qty < 0 or qty > line.verified_packs:
            raise HTTPException(status_code=400, detail="Packed quantity must be between 0 and verified packs.")
        line.packed_packs = qty
        if qty < line.ordered_packs:
            line.discrepancy_status = "SHORT_SUPPLY"
            line.discrepancy_note = f"Packed {qty} of {line.ordered_packs} pack(s)."
            has_short = True
        line.updated_at = utcnow()
    now = utcnow()
    updated = (
        db.query(PharmacyOrder)
        .filter(PharmacyOrder.id == order.id, PharmacyOrder.version == expected_version)
        .update(
            {
                PharmacyOrder.status: "packed",
                PharmacyOrder.version: expected_version + 1,
                PharmacyOrder.packed_by_user_id: user.sub,
                PharmacyOrder.packed_at: now,
                PharmacyOrder.pack_evidence_ref: evidence_ref.strip()[:191],
                PharmacyOrder.has_reconciliation_issue: has_short,
                PharmacyOrder.updated_at: now,
            },
            synchronize_session=False,
        )
    )
    if not updated:
        raise_version_conflict(int(order.version or 1), ctx.correlation_id)
    db.refresh(order)
    append_event_and_outbox(
        db, tenant_id=assignment.tenant_id, aggregate_type="pharmacy_order", aggregate_id=order.id,
        action="PHARMACY_PACKED", previous_state="pharmacist_verified", next_state="packed",
        version=order.version, actor=user, organization_id=order.pharmacy_id,
        correlation_id=ctx.correlation_id, evidence_ref=evidence_ref.strip(),
    )
    body = serialize_order_full(db, order, timeline_steps=_timeline_steps(order))
    save_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="pharmacy_pack",
        resource_id=order_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        status_code=200, response_body=body,
    )
    db.commit()
    return body


def pharmacy_dispatch_order(
    db: Session,
    user: AuthPrincipal,
    order_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    evidence_ref: str,
    courier_name: str,
    courier_phone: Optional[str],
) -> dict[str, Any]:
    from app.services.pharmacy_service import _timeline_steps

    order = _get_order_or_404(db, order_id)
    assignment = require_facility_assignment(
        db, user, facility_type="PHARMACY", facility_id=order.pharmacy_id,
        required_capability="PHARMACY_DISPATCH", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    payload_digest = canonical_digest({
        "expectedVersion": expected_version, "evidenceRef": evidence_ref,
        "courierName": courier_name, "courierPhone": courier_phone,
    })
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="pharmacy_dispatch",
        resource_id=order_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    _check_order_version_and_state(order, expected_version, ("packed",), ctx.correlation_id)
    _validate_rx_binding(db, order)
    for line in ensure_fulfillment_lines(db, order):
        line.dispatched_packs = line.packed_packs
        line.updated_at = utcnow()
    now = utcnow()
    updated = (
        db.query(PharmacyOrder)
        .filter(PharmacyOrder.id == order.id, PharmacyOrder.version == expected_version)
        .update(
            {
                PharmacyOrder.status: "out_for_delivery",
                PharmacyOrder.version: expected_version + 1,
                PharmacyOrder.dispatched_by_user_id: user.sub,
                PharmacyOrder.dispatched_at: now,
                PharmacyOrder.dispatch_evidence_ref: evidence_ref.strip()[:191],
                PharmacyOrder.courier_name: courier_name.strip()[:100],
                PharmacyOrder.courier_phone: (courier_phone or "").strip()[:32] or None,
                PharmacyOrder.updated_at: now,
            },
            synchronize_session=False,
        )
    )
    if not updated:
        raise_version_conflict(int(order.version or 1), ctx.correlation_id)
    db.refresh(order)
    append_event_and_outbox(
        db, tenant_id=assignment.tenant_id, aggregate_type="pharmacy_order", aggregate_id=order.id,
        action="PHARMACY_DISPATCHED", previous_state="packed", next_state="out_for_delivery",
        version=order.version, actor=user, organization_id=order.pharmacy_id,
        correlation_id=ctx.correlation_id, evidence_ref=evidence_ref.strip(),
    )
    body = serialize_order_full(db, order, timeline_steps=_timeline_steps(order))
    save_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="pharmacy_dispatch",
        resource_id=order_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        status_code=200, response_body=body,
    )
    db.commit()
    return body


def pharmacy_deliver_order(
    db: Session,
    user: AuthPrincipal,
    order_id: str,
    *,
    ctx: MutationContext,
    expected_version: int,
    delivery_event_id: str,
    evidence_ref: str,
    line_delivered_packs: Optional[dict[str, int]] = None,
    uncertain_receipt: bool = False,
) -> dict[str, Any]:
    from app.services.pharmacy_service import _timeline_steps

    order = db.get(PharmacyOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Pharmacy order not found.")
    assignment = require_facility_assignment(
        db, user, facility_type="PHARMACY", facility_id=order.pharmacy_id,
        required_capability="PHARMACY_DELIVER", supplied_tenant_id=ctx.tenant_id, correlation_id=ctx.correlation_id,
    )
    payload_digest = canonical_digest({
        "expectedVersion": expected_version, "deliveryEventId": delivery_event_id,
        "evidenceRef": evidence_ref, "lineDeliveredPacks": line_delivered_packs or {},
        "uncertainReceipt": uncertain_receipt,
    })
    cached = check_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="pharmacy_deliver",
        resource_id=order_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        correlation_id=ctx.correlation_id,
    )
    if cached:
        return cached[1]
    # Repeated logistics callback deduplication (even across different Idempotency-Keys).
    if order.status == "delivered" and order.delivery_evidence_ref:
        existing_ev = (
            db.query(PharmacyFulfillmentLine.id)
            .filter(
                PharmacyFulfillmentLine.order_id == order.id,
                PharmacyFulfillmentLine.delivery_event_id == delivery_event_id.strip(),
            )
            .first()
        )
        if existing_ev:
            return serialize_order_full(db, order, timeline_steps=_timeline_steps(order))

    if int(order.version or 1) != expected_version:
        raise_version_conflict(int(order.version or 1), ctx.correlation_id)
    if order.status != "out_for_delivery":
        raise HTTPException(status_code=409, detail="Order must be out_for_delivery before verified delivery.")

    adapter_result = get_delivery_adapter().verify_delivery(
        order_id=order.id,
        delivery_event_id=delivery_event_id,
        evidence_ref=evidence_ref,
    )
    lines = ensure_fulfillment_lines(db, order)
    items_by_id = {it.id: it for it in (order.items or [])}
    has_issue = uncertain_receipt

    for line in lines:
        item = items_by_id[line.order_item_id]
        delivered_qty = int((line_delivered_packs or {}).get(item.id, line.dispatched_packs))
        if delivered_qty < 0 or delivered_qty > line.dispatched_packs:
            raise HTTPException(status_code=400, detail="Delivered quantity must be between 0 and dispatched packs.")
        line.delivered_packs = delivered_qty
        line.delivery_event_id = delivery_event_id.strip()[:80]
        if uncertain_receipt:
            line.received_units = 0
            line.discrepancy_status = "PENDING_RECONCILIATION"
            line.discrepancy_note = "Receipt quantity uncertain; awaiting patient or pharmacy confirmation."
        else:
            line.received_units = delivered_qty * int(line.units_per_pack)
            if delivered_qty < line.ordered_packs:
                line.discrepancy_status = "SHORT_SUPPLY"
                line.discrepancy_note = f"Delivered {delivered_qty} of {line.ordered_packs} pack(s)."
                has_issue = True
            else:
                line.discrepancy_status = "NONE"
        # Deduct delivered qty and release full reserved qty in sole-writer ledger.
        key = medicine_ledger_key(item.medicine_name, item.dosage)
        ledger = (
            db.query(PharmacyInventoryLedger)
            .filter(PharmacyInventoryLedger.pharmacy_id == order.pharmacy_id, PharmacyInventoryLedger.medicine_key == key)
            .first()
        )
        if ledger:
            ledger.reserved = max(0, int(ledger.reserved) - int(line.verified_packs))
            ledger.on_hand = max(int(ledger.reserved), int(ledger.on_hand) - delivered_qty)
            ledger.version = int(ledger.version or 1) + 1
            ledger.updated_at = utcnow()
        line.updated_at = utcnow()

    now = utcnow()
    updated = (
        db.query(PharmacyOrder)
        .filter(PharmacyOrder.id == order.id, PharmacyOrder.version == expected_version)
        .update(
            {
                PharmacyOrder.status: "delivered",
                PharmacyOrder.version: expected_version + 1,
                PharmacyOrder.delivery_evidence_ref: evidence_ref.strip()[:191],
                PharmacyOrder.delivery_adapter: adapter_result["adapter"],
                PharmacyOrder.delivery_verified_at: now,
                PharmacyOrder.delivered_at: now,
                PharmacyOrder.eta_minutes: 0,
                PharmacyOrder.has_reconciliation_issue: has_issue,
                PharmacyOrder.updated_at: now,
            },
            synchronize_session=False,
        )
    )
    if not updated:
        raise_version_conflict(int(order.version or 1), ctx.correlation_id)

    db.refresh(order)
    append_event_and_outbox(
        db,
        tenant_id=assignment.tenant_id,
        aggregate_type="pharmacy_order",
        aggregate_id=order.id,
        action="PHARMACY_DELIVERED_VERIFIED",
        previous_state="out_for_delivery",
        next_state="delivered",
        version=order.version,
        actor=user,
        organization_id=order.pharmacy_id,
        correlation_id=ctx.correlation_id,
        evidence_ref=evidence_ref.strip(),
        summary={"adapter": adapter_result["adapter"], "uncertain": uncertain_receipt, "hasIssue": has_issue},
        outbox_topic="pharmacy.delivery.verified.v1",
        payload_ref=order.id,
    )
    body = serialize_order_full(db, order, timeline_steps=_timeline_steps(order))
    save_idempotency(
        db, actor_id=user.sub, tenant_id=assignment.tenant_id, command="pharmacy_deliver",
        resource_id=order_id, idempotency_key=ctx.idempotency_key, payload_digest=payload_digest,
        status_code=200, response_body=body,
    )
    db.commit()
    return body


def patient_confirm_or_dispute_receipt(
    db: Session,
    user: AuthPrincipal,
    order_id: str,
    *,
    ctx: MutationContext,
    line_id: str,
    received_units: int,
    note: Optional[str],
) -> dict[str, Any]:
    from app.services.pharmacy_service import _timeline_steps

    order = db.get(PharmacyOrder, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Pharmacy order not found.")
    if order.user_id != user.sub:
        raise HTTPException(status_code=403, detail="Not authorized.")
    if order.status != "delivered":
        raise HTTPException(status_code=409, detail="Order is not delivered yet.")
    line = db.query(PharmacyFulfillmentLine).filter(
        PharmacyFulfillmentLine.id == line_id,
        PharmacyFulfillmentLine.order_id == order.id,
    ).first()
    if not line:
        raise HTTPException(status_code=404, detail="Fulfillment line not found.")
    if line.applied_to_balance:
        raise HTTPException(status_code=409, detail="Line balance already applied; request pharmacy reconciliation.")
    max_units = int(line.ordered_packs) * int(line.units_per_pack)
    if received_units < 0 or received_units > max_units:
        raise HTTPException(status_code=400, detail="Received units exceed ordered quantity.")
    line.received_units = received_units
    line.discrepancy_status = "RESOLVED"
    line.discrepancy_note = (note or "Patient confirmed received quantity.").strip()[:500]
    line.updated_at = utcnow()
    all_lines = db.query(PharmacyFulfillmentLine).filter(PharmacyFulfillmentLine.order_id == order.id).all()
    order.has_reconciliation_issue = any(ln.discrepancy_status == "PENDING_RECONCILIATION" for ln in all_lines)
    order.updated_at = utcnow()
    append_event_and_outbox(
        db,
        tenant_id=order.tenant_id or default_facility_tenant("PHARMACY", order.pharmacy_id),
        aggregate_type="pharmacy_order",
        aggregate_id=order.id,
        action="PATIENT_RECEIPT_CONFIRMED",
        previous_state="delivered",
        next_state="delivered",
        version=int(order.version or 1),
        actor=user,
        organization_id=None,
        correlation_id=ctx.correlation_id,
        summary={"lineId": line.id, "receivedUnits": received_units},
        outbox_topic="pharmacy.delivery.verified.v1",
        payload_ref=line.id,
    )
    db.commit()
    db.refresh(order)
    return serialize_order_full(db, order, timeline_steps=_timeline_steps(order))
