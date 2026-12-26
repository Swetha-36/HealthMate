"""SQLAlchemy 2.0 model for the additive Vitals & Biomarker Trend Hub."""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class VitalReading(Base):
    __tablename__ = "vital_readings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    patient_id: Mapped[str] = mapped_column(
        ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[Optional[str]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    metric_type: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    value_primary: Mapped[float] = mapped_column(Float, nullable=False)
    value_secondary: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    unit: Mapped[str] = mapped_column(String(16), nullable=False)
    context: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    status_level: Mapped[str] = mapped_column(String(16), nullable=False)
    status_label: Mapped[str] = mapped_column(String(64), nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "metric_type IN ('BP', 'GLUCOSE', 'HEART_RATE', 'WEIGHT', 'SPO2')",
            name="ck_vital_metric_type",
        ),
        CheckConstraint(
            "status_level IN ('GREEN', 'AMBER', 'RED', 'INFO')",
            name="ck_vital_status_level",
        ),
    )
