"""SQLAlchemy ORM models for Home Caretakers, Nursing, Physio & Hospital Companions."""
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
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CareProvider(Base):
    __tablename__ = "care_providers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    clinical_tier: Mapped[str] = mapped_column(String(24), nullable=False)
    qualification: Mapped[str] = mapped_column(String(160), nullable=False)
    agency_name: Mapped[str] = mapped_column(String(140), nullable=False)
    gov_id_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    background_check_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="verified"
    )
    experience_years: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    languages_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    specializations_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    service_areas_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    hourly_rate_inr: Mapped[float] = mapped_column(Float, nullable=False, default=350.0)
    shift_rate_inr: Mapped[float] = mapped_column(Float, nullable=False, default=1400.0)
    monthly_rate_inr: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    rating: Mapped[float] = mapped_column(Float, nullable=False, default=4.7)
    reviews_count: Mapped[int] = mapped_column(Integer, nullable=False, default=40)
    replacement_policy: Mapped[str] = mapped_column(
        String(160), nullable=False, default="Guaranteed replacement within 4 hours"
    )
    gender: Mapped[str] = mapped_column(String(20), nullable=False, default="female")
    is_available_today: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    __table_args__ = (
        CheckConstraint(
            "category IN ('elderly_caretaker', 'home_nurse', 'physiotherapist', 'hospital_companion', 'post_surgery_care')",
            name="care_provider_valid_category",
        ),
        CheckConstraint(
            "clinical_tier IN ('clinical', 'non_clinical')",
            name="care_provider_valid_tier",
        ),
        CheckConstraint(
            "background_check_status IN ('verified', 'pending')",
            name="care_provider_valid_bgc",
        ),
    )


class HomeCareBooking(Base):
    __tablename__ = "home_care_bookings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    booking_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    family_member_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    patient_name: Mapped[str] = mapped_column(String(120), nullable=False)
    linked_appointment_id: Mapped[Optional[str]] = mapped_column(
        String(64), nullable=True, index=True
    )
    provider_id: Mapped[str] = mapped_column(
        ForeignKey("care_providers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    provider_name: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    clinical_tier: Mapped[str] = mapped_column(String(24), nullable=False)
    booking_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="shift_12h")
    scheduled_date: Mapped[str] = mapped_column(String(32), nullable=False)
    start_time: Mapped[str] = mapped_column(String(16), nullable=False)
    duration_label: Mapped[str] = mapped_column(String(40), nullable=False, default="12 Hours")
    service_address: Mapped[str] = mapped_column(Text, nullable=False)
    hospital_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    care_instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    consent_family_updates: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    arrival_otp: Mapped[str] = mapped_column(String(6), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="confirmed", index=True)
    total_inr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )
    checked_in_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    checked_out_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    care_logs: Mapped[list["CareShiftLog"]] = relationship(
        "CareShiftLog",
        back_populates="booking",
        cascade="all, delete-orphan",
        lazy="selectin",
    )

    __table_args__ = (
        CheckConstraint(
            "booking_mode IN ('hourly', 'shift_12h', 'per_trip', 'package_5')",
            name="home_care_valid_mode",
        ),
        CheckConstraint(
            "status IN ('confirmed', 'en_route', 'in_progress', 'completed', 'cancelled', 'replacement_requested')",
            name="home_care_valid_status",
        ),
    )


class CareShiftLog(Base):
    __tablename__ = "care_shift_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    booking_id: Mapped[str] = mapped_column(
        ForeignKey("home_care_bookings.id", ondelete="CASCADE"), nullable=False, index=True
    )
    event_type: Mapped[str] = mapped_column(String(32), nullable=False)
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    detail: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status_badge: Mapped[str] = mapped_column(String(24), nullable=False, default="completed")
    logged_by: Mapped[str] = mapped_column(String(100), nullable=False)
    logged_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    booking: Mapped[HomeCareBooking] = relationship("HomeCareBooking", back_populates="care_logs")

    __table_args__ = (
        CheckConstraint(
            "event_type IN ('arrived', 'meal', 'medicine_reminder', 'mobility', 'vitals_check', 'hospital_checkin', 'report_collected', 'note', 'departed', 'escalation')",
            name="care_log_valid_event",
        ),
        CheckConstraint(
            "status_badge IN ('completed', 'info', 'attention')",
            name="care_log_valid_badge",
        ),
    )
