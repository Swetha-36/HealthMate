"""Read-only dry-run inventory of legacy/uncertain lab reports and pharmacy fulfillments.

Outputs aggregate counts and evidence categories ONLY. Never mutates data, deletes
documents, reverses balances, infers falsity from filenames/values, or prints PHI/IDs.
"""
import json

from sqlalchemy import func

from app.db.session import SessionLocal
from app.models.diagnostics_recovery import DiagnosticBooking
from app.models.domain import MedicalDocument
from app.models.pharmacy import PharmacyOrder


def run_inventory() -> dict:
    with SessionLocal() as db:
        diag_total = db.query(func.count(DiagnosticBooking.id)).scalar() or 0
        diag_synced_no_artifact = (
            db.query(func.count(DiagnosticBooking.id))
            .filter(
                DiagnosticBooking.report_synced.is_(True),
                DiagnosticBooking.source_verified.is_(False),
            )
            .scalar()
            or 0
        )
        diag_verified = (
            db.query(func.count(DiagnosticBooking.id))
            .filter(DiagnosticBooking.source_verified.is_(True))
            .scalar()
            or 0
        )
        diag_flagged_legacy = (
            db.query(func.count(DiagnosticBooking.id))
            .filter(DiagnosticBooking.legacy_unverified.is_(True))
            .scalar()
            or 0
        )

        rx_total = db.query(func.count(PharmacyOrder.id)).scalar() or 0
        rx_restocked_no_delivery_evidence = (
            db.query(func.count(PharmacyOrder.id))
            .filter(
                PharmacyOrder.stock_restocked.is_(True),
                PharmacyOrder.delivery_evidence_ref.is_(None),
            )
            .scalar()
            or 0
        )
        rx_verified_delivery = (
            db.query(func.count(PharmacyOrder.id))
            .filter(PharmacyOrder.delivery_evidence_ref.is_not(None))
            .scalar()
            or 0
        )
        rx_flagged_legacy = (
            db.query(func.count(PharmacyOrder.id))
            .filter(PharmacyOrder.legacy_unverified.is_(True))
            .scalar()
            or 0
        )

        docs_lab_no_binary = (
            db.query(func.count(MedicalDocument.id))
            .filter(
                MedicalDocument.category == "Lab Report",
                MedicalDocument.storage_key.is_(None),
                MedicalDocument.deleted_at.is_(None),
            )
            .scalar()
            or 0
        )
        docs_invoice_no_binary = (
            db.query(func.count(MedicalDocument.id))
            .filter(
                MedicalDocument.category == "Billing & Invoice",
                MedicalDocument.storage_key.is_(None),
                MedicalDocument.deleted_at.is_(None),
            )
            .scalar()
            or 0
        )

    return {
        "mode": "DRY_RUN_READ_ONLY",
        "note": "Aggregate counts only. Zero records altered; ambiguous items require authorized human review.",
        "diagnostics": {
            "totalBookings": diag_total,
            "syncedWithoutVerifiedSource": diag_synced_no_artifact,
            "verifiedSourceReleases": diag_verified,
            "flaggedLegacyUnverified": diag_flagged_legacy,
        },
        "pharmacy": {
            "totalOrders": rx_total,
            "restockedWithoutDeliveryEvidence": rx_restocked_no_delivery_evidence,
            "verifiedDeliveryEvidence": rx_verified_delivery,
            "flaggedLegacyUnverified": rx_flagged_legacy,
        },
        "medicalDocuments": {
            "labReportsWithoutStoredBinary": docs_lab_no_binary,
            "invoicesWithoutStoredBinary": docs_invoice_no_binary,
        },
    }


if __name__ == "__main__":
    print(json.dumps(run_inventory(), indent=2))
