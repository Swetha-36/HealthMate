"""Transactional outbox worker for Pass 5 diagnostics & pharmacy care workflows."""
import argparse
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.care_workflows import PharmacyFulfillmentLine, WorkflowOutbox
from app.models.diagnostics_recovery import DiagnosticBooking
from app.models.domain import Medicine, Notification
from app.models.pharmacy import PharmacyOrder
from app.services.serializers import create_id

logger = logging.getLogger("healthmate.care_workflows.worker")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_notification(
    db: Session,
    *,
    user_id: str,
    category: str,
    title: str,
    body: str,
    related_id: str,
    dedupe_key: str,
) -> None:
    existing = (
        db.query(Notification.id)
        .filter(
            Notification.user_id == user_id,
            Notification.category == category,
            Notification.related_id == dedupe_key,
        )
        .first()
    )
    if existing:
        return
    db.add(
        Notification(
            id=create_id("notif"),
            user_id=user_id,
            category=category,
            title=title,
            body=body,
            related_id=dedupe_key,
            is_read=False,
        )
    )


def _handle_outbox_item(db: Session, row: WorkflowOutbox) -> None:
    if row.topic == "diagnostics.report.released.v1":
        booking = db.get(DiagnosticBooking, row.aggregate_id)
        if not booking or booking.status != "report_ready":
            return
        _ensure_notification(
            db,
            user_id=booking.user_id,
            category="LAB_REPORT_READY",
            title=f"Verified Lab Report Ready · {booking.booking_code}",
            body=f"Report v{booking.current_report_version} released by {booking.lab_name}. Open Health Records to review.",
            related_id=booking.id,
            dedupe_key=f"{booking.id}:v{booking.current_report_version}",
        )
        return

    if row.topic == "diagnostics.report.corrected.v1":
        booking = db.get(DiagnosticBooking, row.aggregate_id)
        if not booking or booking.status != "report_ready":
            return
        _ensure_notification(
            db,
            user_id=booking.user_id,
            category="LAB_REPORT_CORRECTED",
            title=f"Updated Lab Report · {booking.booking_code}",
            body=f"Corrected report v{booking.current_report_version} supersedes the prior version. Open Records to review.",
            related_id=booking.id,
            dedupe_key=f"{booking.id}:v{booking.current_report_version}",
        )
        return

    if row.topic == "pharmacy.delivery.verified.v1":
        order = db.get(PharmacyOrder, row.aggregate_id)
        if not order or order.status != "delivered":
            return
        lines = (
            db.query(PharmacyFulfillmentLine)
            .filter(PharmacyFulfillmentLine.order_id == order.id)
            .all()
        )
        applied_any = False
        for line in lines:
            if line.discrepancy_status not in ("NONE", "RESOLVED"):
                continue
            if not line.medicine_id or line.received_units <= 0:
                continue
            # Atomic CAS flag guarantees zero double-increment even across crashes/retries.
            claimed = (
                db.query(PharmacyFulfillmentLine)
                .filter(
                    PharmacyFulfillmentLine.id == line.id,
                    PharmacyFulfillmentLine.applied_to_balance.is_(False),
                )
                .update(
                    {PharmacyFulfillmentLine.applied_to_balance: True, PharmacyFulfillmentLine.updated_at: utcnow()},
                    synchronize_session=False,
                )
            )
            if not claimed:
                continue
            med = db.get(Medicine, line.medicine_id)
            if med and med.deleted_at is None:
                # Never activate or alter medication schedules on delivery.
                med.pills_remaining = max(0, int(med.pills_remaining or 0)) + int(line.received_units)
                applied_any = True

        if applied_any or any(ln.applied_to_balance for ln in lines):
            order.stock_restocked = True

        _ensure_notification(
            db,
            user_id=order.user_id,
            category="PHARMACY_DELIVERED",
            title=f"Verified Delivery · {order.order_number}",
            body=(
                f"Order delivered by {order.pharmacy_name}. "
                + ("Check pending quantity review." if order.has_reconciliation_issue else "Review received quantities in Pharmacy.")
            ),
            related_id=order.id,
            dedupe_key=f"{order.id}:delivered",
        )
        return

    raise ValueError(f"Unsupported outbox topic: {row.topic}")


def process_outbox_batch(db: Session, limit: int = 50) -> dict[str, int]:
    now = utcnow()
    candidates = (
        db.query(WorkflowOutbox)
        .filter(
            WorkflowOutbox.status == "PENDING",
            WorkflowOutbox.next_attempt_at <= now,
        )
        .order_by(WorkflowOutbox.created_at.asc(), WorkflowOutbox.sequence.asc())
        .limit(limit)
        .all()
    )
    processed = 0
    failed = 0
    dead_lettered = 0
    for item in candidates:
        claimed = (
            db.query(WorkflowOutbox)
            .filter(WorkflowOutbox.id == item.id, WorkflowOutbox.status == "PENDING")
            .update(
                {WorkflowOutbox.status: "PROCESSING", WorkflowOutbox.attempts: item.attempts + 1},
                synchronize_session=False,
            )
        )
        db.commit()
        if not claimed:
            continue

        row = db.get(WorkflowOutbox, item.id)
        if not row:
            continue
        try:
            _handle_outbox_item(db, row)
            row.status = "DONE"
            row.processed_at = utcnow()
            row.last_error = None
            db.commit()
            processed += 1
        except Exception as exc:
            db.rollback()
            row = db.get(WorkflowOutbox, item.id)
            if row:
                row.last_error = str(exc)[:240]
                if row.attempts >= row.max_attempts:
                    row.status = "DEAD_LETTER"
                    dead_lettered += 1
                else:
                    backoff_sec = min(300, 5 * (2 ** max(0, row.attempts - 1)))
                    row.status = "PENDING"
                    row.next_attempt_at = utcnow() + timedelta(seconds=backoff_sec)
                    failed += 1
                db.commit()
            logger.exception("Outbox item failed event_id=%s", item.event_id)

    return {"processed": processed, "retried": failed, "deadLettered": dead_lettered}


def main() -> None:
    parser = argparse.ArgumentParser(description="Process Pass 5 care-workflow transactional outbox.")
    parser.add_argument("--limit", type=int, default=50)
    args = parser.parse_args()
    with SessionLocal() as db:
        result = process_outbox_batch(db, limit=max(1, min(args.limit, 200)))
    print(result)


if __name__ == "__main__":
    main()
