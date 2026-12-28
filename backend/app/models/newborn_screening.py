"""SQLAlchemy 2.0 ORM models for the Newborn Screening (NBS) & Birth-Condition Ecosystem."""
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
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class NewbornProfile(Base):
    __tablename__ = "newborn_profiles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    baby_name: Mapped[str] = mapped_column(String(120), nullable=False)
    birth_datetime: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    gestational_weeks: Mapped[float] = mapped_column(Float, nullable=False)
    birth_weight_grams: Mapped[int] = mapped_column(Integer, nullable=False)
    risk_flags_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    linked_pediatrician_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True, index=True)
    linked_hospital_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    g6pd_alert_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class NewbornScreeningRecord(Base):
    __tablename__ = "newborn_screening_records"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    newborn_profile_id: Mapped[str] = mapped_column(
        ForeignKey("newborn_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    test_code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="PENDING", index=True)
    collected_age_hours: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    lab_name: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    result_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    flag_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    confirmatory_test: Mapped[Optional[str]] = mapped_column(String(191), nullable=True)
    recommended_specialist: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    followup_deadline_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    doctor_alerted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING', 'BOOKED', 'NORMAL', 'BORDERLINE_REPEAT', "
            "'SCREEN_POSITIVE_PRIORITY', 'EMERGENCY_RED_FLAG')",
            name="nbs_record_valid_status",
        ),
    )


class NewbornStoolCheck(Base):
    __tablename__ = "newborn_stool_checks"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    newborn_profile_id: Mapped[str] = mapped_column(
        ForeignKey("newborn_profiles.id", ondelete="CASCADE"), nullable=False, index=True
    )
    swatch_number: Mapped[int] = mapped_column(Integer, nullable=False)
    baby_age_days: Mapped[int] = mapped_column(Integer, nullable=False)
    jaundice_present: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    dark_urine: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    flagged_biliary_atresia_risk: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint("swatch_number >= 1 AND swatch_number <= 6", name="nbs_stool_valid_swatch"),
    )
