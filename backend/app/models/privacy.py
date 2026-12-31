"""Privacy records. Only opaque references and policy metadata are stored in clear."""

from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import Boolean, DateTime, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Record:
    id: Mapped[str] = mapped_column(String(64), primary_key=True, default=lambda: str(uuid4()))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Consent(Record, Base):
    __tablename__ = "privacy_choices"
    __table_args__ = (UniqueConstraint("subject", "purpose"),)
    subject: Mapped[str] = mapped_column(String(64), index=True)
    purpose: Mapped[str] = mapped_column(String(64))
    granted: Mapped[bool] = mapped_column(Boolean)
    version: Mapped[int] = mapped_column(Integer)
    notice: Mapped[str] = mapped_column(String(64))
    language: Mapped[str] = mapped_column(String(8))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Event(Record, Base):
    __tablename__ = "privacy_events"
    subject: Mapped[str] = mapped_column(String(64), index=True)
    actor: Mapped[str] = mapped_column(String(64))
    action: Mapped[str] = mapped_column(String(64))
    purpose: Mapped[str] = mapped_column(String(64))
    recipient: Mapped[str | None] = mapped_column(String(120))
    evidence: Mapped[str | None] = mapped_column(Text)
    request_key: Mapped[str | None] = mapped_column(String(80), unique=True)


class Case(Record, Base):
    __tablename__ = "privacy_cases"
    subject: Mapped[str] = mapped_column(String(64), index=True)
    kind: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(30), default="OPEN", index=True)
    details: Mapped[str | None] = mapped_column(Text)
    response: Mapped[str | None] = mapped_column(Text)
    due: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    closed: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    hold: Mapped[bool] = mapped_column(Boolean, default=False)


class Incident(Record, Base):
    __tablename__ = "privacy_incidents"
    reference: Mapped[str] = mapped_column(String(80), unique=True)
    discovered: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    cert_required: Mapped[bool] = mapped_column(Boolean)
    board_initial: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    individuals: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    detailed: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cert: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class StaffFactor(Record, Base):
    __tablename__ = "staff_factors"
    subject: Mapped[str] = mapped_column(String(64), unique=True)
    encrypted: Mapped[str] = mapped_column(Text)
    last_counter: Mapped[int] = mapped_column(Integer, default=-1)


class LoginSession(Record, Base):
    __tablename__ = "login_sessions"
    subject: Mapped[str] = mapped_column(String(64), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)
    mfa: Mapped[bool] = mapped_column(Boolean, default=False)
    scope: Mapped[str] = mapped_column(String(64))


class Authority(Record, Base):
    __tablename__ = "privacy_authorities"
    subject: Mapped[str] = mapped_column(String(64), index=True)
    case_id: Mapped[str] = mapped_column(String(64), unique=True)
    kind: Mapped[str] = mapped_column(String(32))
    evidence: Mapped[str] = mapped_column(Text)
    valid_until: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)
