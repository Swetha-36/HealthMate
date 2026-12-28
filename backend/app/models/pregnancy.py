"""SQLAlchemy 2.0 models for the additive Pregnancy Care & Maternity Journey module."""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PregnancyProfile(Base):
    __tablename__ = "pregnancy_profiles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    gestational_weeks_at_start: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    pregnancy_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    lmp_date: Mapped[Optional[str]] = mapped_column(String(24))
    edd_date: Mapped[Optional[str]] = mapped_column(String(24))
    rh_status: Mapped[str] = mapped_column(String(24), default="Not sure", nullable=False)
    is_high_risk: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "gestational_weeks_at_start >= 1 AND gestational_weeks_at_start <= 42",
            name="ck_pregnancy_weeks_range",
        ),
    )


class PregnancyVisitLog(Base):
    __tablename__ = "pregnancy_visit_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    visit_code: Mapped[str] = mapped_column(String(64), nullable=False)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    visit_date: Mapped[Optional[str]] = mapped_column(String(24))
    notes: Mapped[Optional[str]] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("patient_id", "visit_code", name="uq_pregnancy_visit_patient_code"),
    )


class PregnancySupplementLog(Base):
    __tablename__ = "pregnancy_supplement_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    log_date: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    supplement_code: Mapped[str] = mapped_column(String(64), nullable=False)
    taken: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint(
            "patient_id",
            "log_date",
            "supplement_code",
            name="uq_pregnancy_supp_patient_date_code",
        ),
    )


class PregnancySymptomLog(Base):
    __tablename__ = "pregnancy_symptom_logs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    gestational_week: Mapped[int] = mapped_column(Integer, nullable=False)
    symptoms_json: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    severity: Mapped[str] = mapped_column(String(24), default="Mild", nullable=False)
    triage_level: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    triage_summary: Mapped[str] = mapped_column(Text, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    logged_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "triage_level IN ('GREEN', 'AMBER', 'RED')",
            name="ck_pregnancy_triage_level",
        ),
    )


class PregnancyKickSession(Base):
    __tablename__ = "pregnancy_kick_sessions"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    gestational_week: Mapped[int] = mapped_column(Integer, nullable=False)
    kick_count: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    reduced_movement_flag: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    completed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
