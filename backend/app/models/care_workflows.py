"""ORM models for Pass 5 verified lab & pharmacy care workflows."""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CareFacilityAssignment(Base):
    """Authoritative staff-to-facility capability binding with expiry and revocation."""

    __tablename__ = "care_facility_assignments"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    facility_type: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    facility_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    tenant_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    capabilities_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    verification_evidence_ref: Mapped[str] = mapped_column(String(191), nullable=False)
    credential_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    valid_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    granted_by_user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    __table_args__ = (
        CheckConstraint("facility_type IN ('LAB', 'PHARMACY')", name="ck_cfa_facility_type"),
        UniqueConstraint(
            "user_id", "facility_type", "facility_id", name="uq_cfa_user_facility"
        ),
    )


class WorkflowIdempotencyKey(Base):
    """Persisted idempotency keyed by actor, tenant, command, resource, and client UUID."""

    __tablename__ = "workflow_idempotency_keys"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    tenant_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    command: Mapped[str] = mapped_column(String(80), nullable=False)
    resource_id: Mapped[str] = mapped_column(String(64), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(64), nullable=False)
    payload_digest: Mapped[str] = mapped_column(String(64), nullable=False)
    status_code: Mapped[int] = mapped_column(Integer, nullable=False, default=200)
    response_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint(
            "actor_id",
            "tenant_id",
            "command",
            "resource_id",
            "idempotency_key",
            name="uq_wf_idempotency_scope",
        ),
    )


class WorkflowEvent(Base):
    """Attributable SQL workflow event history (NOT immutable WORM storage)."""

    __tablename__ = "workflow_events"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    event_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    tenant_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    aggregate_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    aggregate_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    previous_state: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)
    next_state: Mapped[str] = mapped_column(String(48), nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    actor_user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(40), nullable=False)
    organization_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    correlation_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    evidence_ref: Mapped[Optional[str]] = mapped_column(String(191), nullable=True)
    summary_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint(
            "aggregate_type", "aggregate_id", "sequence", name="uq_wf_event_agg_seq"
        ),
    )


class WorkflowOutbox(Base):
    """Transactional outbox with envelope metadata for reliable local worker execution."""

    __tablename__ = "workflow_outbox"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    event_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    tenant_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    topic: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    aggregate_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    payload_ref: Mapped[str] = mapped_column(String(191), nullable=False)
    correlation_id: Mapped[str] = mapped_column(String(64), nullable=False)
    schema_version: Mapped[str] = mapped_column(String(16), nullable=False, default="1")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="PENDING", index=True)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    next_attempt_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_error: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    processed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING', 'PROCESSING', 'DONE', 'DEAD_LETTER')",
            name="ck_wf_outbox_status",
        ),
    )


class DiagnosticReportVersion(Base):
    """Versioned lab report release referencing an encrypted MedicalDocument artifact."""

    __tablename__ = "diagnostic_report_versions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    booking_id: Mapped[str] = mapped_column(
        ForeignKey("diagnostic_bookings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    lab_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    tenant_id: Mapped[str] = mapped_column(String(64), nullable=False)
    document_id: Mapped[str] = mapped_column(
        ForeignKey("medical_documents.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    supersedes_version_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    correction_reason: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_current: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, index=True)
    specimen_ref: Mapped[str] = mapped_column(String(120), nullable=False)
    accession_number: Mapped[str] = mapped_column(String(120), nullable=False)
    checksum_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    provenance_type: Mapped[str] = mapped_column(
        String(40), nullable=False, default="VERIFIED_LAB_ARTIFACT"
    )
    structured_measurements_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    clinical_signed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    evidence_ref: Mapped[str] = mapped_column(String(191), nullable=False)
    released_by_user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    released_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("booking_id", "version_number", name="uq_diag_report_ver"),
    )


class PharmacyInventoryLedger(Base):
    """Sole-writer inventory ledger enforcing 0 <= reserved <= on_hand."""

    __tablename__ = "pharmacy_inventory_ledger"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    pharmacy_id: Mapped[str] = mapped_column(
        ForeignKey("pharmacy_partners.id", ondelete="CASCADE"), nullable=False, index=True
    )
    medicine_key: Mapped[str] = mapped_column(String(191), nullable=False)
    on_hand: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reserved: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    __table_args__ = (
        UniqueConstraint("pharmacy_id", "medicine_key", name="uq_rx_ledger_pharm_key"),
        CheckConstraint(
            "on_hand >= 0 AND reserved >= 0 AND reserved <= on_hand",
            name="ck_rx_ledger_nonneg_bounds",
        ),
    )


class PharmacyFulfillmentLine(Base):
    """Per-line fulfillment quantities, Rx version binding, and single-apply balance flag."""

    __tablename__ = "pharmacy_fulfillment_lines"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    order_id: Mapped[str] = mapped_column(
        ForeignKey("pharmacy_orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order_item_id: Mapped[str] = mapped_column(
        ForeignKey("pharmacy_order_items.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    medicine_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    ordered_packs: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    units_per_pack: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    verified_packs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    packed_packs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    dispatched_packs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    delivered_packs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    received_units: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    applied_to_balance: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    discrepancy_status: Mapped[str] = mapped_column(String(32), nullable=False, default="NONE")
    discrepancy_note: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    delivery_event_id: Mapped[Optional[str]] = mapped_column(String(80), nullable=True, index=True)
    prescription_document_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    prescription_version: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "discrepancy_status IN ('NONE', 'SHORT_SUPPLY', 'PENDING_RECONCILIATION', 'RESOLVED')",
            name="ck_rx_line_discrepancy",
        ),
    )
