"""SQLAlchemy ORM models for Connected Diagnostics, Recovery at Home & Live OPD Queue."""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    false,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class DiagnosticLab(Base):
    __tablename__ = "diagnostic_labs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    nabl_accredited: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    nabl_cert_number: Mapped[str] = mapped_column(String(80), nullable=False)
    area: Mapped[str] = mapped_column(String(120), nullable=False)
    city: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    distance_km: Mapped[float] = mapped_column(Float, nullable=False, default=2.0)
    rating: Mapped[float] = mapped_column(Float, nullable=False, default=4.7)
    supports_home_collection: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    supports_imaging_scans: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    home_collection_fee_inr: Mapped[float] = mapped_column(Float, nullable=False, default=150.0)
    report_turnaround_hours: Mapped[int] = mapped_column(Integer, nullable=False, default=12)
    tenant_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    verified_fulfillment: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=false())


class DiagnosticBooking(Base):
    __tablename__ = "diagnostic_bookings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    booking_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    family_member_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    patient_name: Mapped[str] = mapped_column(String(120), nullable=False)
    lab_id: Mapped[str] = mapped_column(
        ForeignKey("diagnostic_labs.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    lab_name: Mapped[str] = mapped_column(String(160), nullable=False)
    booking_type: Mapped[str] = mapped_column(String(24), nullable=False, default="home_collection")
    tests_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    ordered_by_doctor: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    linked_appointment_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    scheduled_date: Mapped[str] = mapped_column(String(32), nullable=False)
    slot_time: Mapped[str] = mapped_column(String(32), nullable=False)
    collection_address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    technician_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    technician_phone: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    verification_otp: Mapped[str] = mapped_column(String(6), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="booked", index=True)
    total_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    report_record_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    report_summary_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    report_synced: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default="1")
    tenant_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    assigned_tech_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    specimen_ref: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    accession_number: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    rejection_reason: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    last_actor_user_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    last_correlation_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    source_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=false())
    current_report_version: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    legacy_unverified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=false())
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "booking_type IN ('home_collection', 'centre_scan')",
            name="diag_booking_valid_type",
        ),
        CheckConstraint(
            "status IN ('booked', 'technician_assigned', 'sample_collected', 'sample_rejected', 'processing', 'report_ready', 'rejected', 'cancelled')",
            name="diag_booking_valid_status",
        ),
    )


class RecoveryPlan(Base):
    __tablename__ = "recovery_plans"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    family_member_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    patient_name: Mapped[str] = mapped_column(String(120), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    hospital_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    discharging_doctor: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    discharge_date: Mapped[str] = mapped_column(String(32), nullable=False)
    target_days: Mapped[int] = mapped_column(Integer, nullable=False, default=14)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="active")
    checklist_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('active', 'completed')",
            name="recovery_plan_valid_status",
        ),
    )


class OpdQueueState(Base):
    __tablename__ = "opd_queue_states"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    appointment_id: Mapped[str] = mapped_column(
        ForeignKey("appointments.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    doctor_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    hospital_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    patient_token: Mapped[int] = mapped_column(Integer, nullable=False, default=24)
    current_token: Mapped[int] = mapped_column(Integer, nullable=False, default=18)
    avg_minutes_per_patient: Mapped[int] = mapped_column(Integer, nullable=False, default=6)
    hospital_travel_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=12)
    queue_status: Mapped[str] = mapped_column(String(24), nullable=False, default="live")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "queue_status IN ('scheduled', 'live', 'your_turn', 'completed', 'delayed')",
            name="opd_queue_valid_status",
        ),
    )
