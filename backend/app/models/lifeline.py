"""Additive emergency coordination records. No privilege is derived from client input."""

import secrets
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped
from sqlalchemy.orm import mapped_column as C

from app.db.base import Base
from app.db.spatial import geo_point_type


def now():
    return datetime.now(timezone.utc)


def key():
    return secrets.token_hex(16)


def pk():
    return C(String(64), primary_key=True, default=key)


def timecol():
    return C(DateTime(timezone=True))


def ref(fk=None, ondelete=None):
    if fk:
        return C(String(64), ForeignKey(fk, ondelete=ondelete), index=True, nullable=False)
    return C(String(64), index=True, nullable=False)


class Access(Base):
    __tablename__ = "lifeline_staff"
    user_id = pk()
    bank: Mapped[str | None] = C(String(64))
    pharmacy: Mapped[str | None] = C(String(64))
    lat: Mapped[float | None] = C(Float)
    lon: Mapped[float | None] = C(Float)


class Donor(Base):
    __tablename__ = "lifeline_donors"
    user_id = pk()
    group: Mapped[str] = C(String(4), nullable=False)
    active: Mapped[bool | None] = C(Boolean, default=False)
    lat: Mapped[float | None] = C(Float)
    lon: Mapped[float | None] = C(Float)
    location = C(geo_point_type())
    last: Mapped[str | None] = C(String(10))
    until = timecol()
    proof: Mapped[str | None] = C(Text)
    device: Mapped[str | None] = C(Text)
    device_installation_id: Mapped[str | None] = C(String(64), nullable=True)
    device_updated_at = timecol()
    refreshed = timecol()
    __table_args__ = (Index("ix_life_donor_geo", "location", postgresql_using="gist"),)


class Case(Base):
    __tablename__ = "lifeline_cases"
    id = pk()
    owner = ref()
    member: Mapped[str | None] = C(String(64))
    bank: Mapped[str] = C(
        String(64),
        ForeignKey("hospitals.id", name="fk_lifeline_cases_bank"),
        index=True,
        nullable=False,
    )
    group: Mapped[str | None] = C(String(4))
    product: Mapped[str | None] = C(String(24))
    units: Mapped[int | None] = C(Integer)
    filled: Mapped[int | None] = C(Integer, default=0)
    critical: Mapped[bool | None] = C(Boolean)
    ward: Mapped[str | None] = C(String(100))
    proof: Mapped[str | None] = C(Text)
    state: Mapped[str | None] = C(String(24), index=True)
    reason: Mapped[str | None] = C(String(300))
    opened: Mapped[datetime | None] = C(DateTime(timezone=True), default=now)
    verified = timecol()
    expires = timecol()
    ring: Mapped[int | None] = C(Integer, default=0)
    nonce: Mapped[str | None] = C(String(80))
    __table_args__ = (
        UniqueConstraint("owner", "nonce"),
        CheckConstraint("units > 0 AND filled BETWEEN 0 AND units", name="filled_bounds"),
    )


class Invite(Base):
    __tablename__ = "lifeline_invites"
    id = pk()
    case_id: Mapped[str] = C(
        String(64),
        ForeignKey("lifeline_cases.id", ondelete="CASCADE", name="fk_lifeline_invites_case_id"),
        index=True,
        nullable=False,
    )
    donor = ref()
    distance: Mapped[float | None] = C(Float)
    state: Mapped[str | None] = C(String(24), default="OFFERED")
    token: Mapped[str | None] = C(String(80), unique=True)
    sent = timecol()
    delivery_state: Mapped[str] = C(String(24), nullable=False, default="QUEUED", index=True)
    delivery_attempts: Mapped[int] = C(Integer, nullable=False, default=0)
    next_attempt_at = timecol()
    lease_owner: Mapped[str | None] = C(String(64), nullable=True)
    lease_expires_at = timecol()
    provider_ticket_id: Mapped[str | None] = C(String(96), nullable=True)
    last_error_code: Mapped[str | None] = C(String(48), nullable=True)
    receipt_checked_at = timecol()
    __table_args__ = (UniqueConstraint("case_id", "donor"),)


class Lot(Base):
    __tablename__ = "lifeline_lots"
    id = pk()
    pharmacy: Mapped[str] = C(
        String(64),
        ForeignKey("pharmacy_partners.id", name="fk_lifeline_lots_pharmacy"),
        index=True,
        nullable=False,
    )
    name: Mapped[str | None] = C(String(128))
    salt: Mapped[str | None] = C(String(128))
    strength: Mapped[str | None] = C(String(64))
    batch: Mapped[str | None] = C(String(64))
    expiry: Mapped[str | None] = C(String(10))
    count: Mapped[int | None] = C(Integer)
    observed = timecol()
    version: Mapped[int | None] = C(Integer, default=1)
    blocked: Mapped[bool | None] = C(Boolean, default=False)
    __table_args__ = (
        UniqueConstraint("pharmacy", "name", "strength", "batch"),
        CheckConstraint("count >= 0", name="stock_bounds"),
    )


class Hold(Base):
    __tablename__ = "lifeline_holds"
    id = pk()
    owner = ref()
    lot: Mapped[str] = C(
        String(64),
        ForeignKey("lifeline_lots.id", ondelete="CASCADE", name="fk_lifeline_holds_lot"),
        index=True,
        nullable=False,
    )
    units: Mapped[int] = C(Integer, nullable=False)
    expires = timecol()
    state: Mapped[str | None] = C(String(24), default="HELD")
    nonce: Mapped[str | None] = C(String(80))
    __table_args__ = (
        UniqueConstraint("owner", "nonce"),
        CheckConstraint("units > 0", name="hold_positive"),
    )


class Ride(Base):
    __tablename__ = "lifeline_rides"
    id = pk()
    incident: Mapped[str | None] = C(
        String(64),
        ForeignKey("emergency_requests.id", name="fk_lifeline_rides_incident"),
        unique=True,
        nullable=True,
    )
    fleet: Mapped[str | None] = C(String(30))
    bed = timecol()
    bed_site: Mapped[str | None] = C(String(64))
    handover_code: Mapped[str | None] = C(String(24), nullable=True)
    created: Mapped[datetime | None] = C(DateTime(timezone=True), default=now)


class BankOffer(Base):
    __tablename__ = "lifeline_bank_offers"
    id = pk()
    case_id: Mapped[str] = C(
        String(64),
        ForeignKey("lifeline_cases.id", ondelete="CASCADE", name="fk_lifeline_bank_offers_case_id"),
        index=True,
        nullable=False,
    )
    bank: Mapped[str] = C(
        String(64),
        ForeignKey("hospitals.id", name="fk_lifeline_bank_offers_bank"),
        index=True,
        nullable=False,
    )
    units: Mapped[int | None] = C(Integer, default=0)
    expires = timecol()
    __table_args__ = (UniqueConstraint("case_id", "bank"),)


class WorkerState(Base):
    __tablename__ = "lifeline_worker_state"
    name: Mapped[str] = C(String(48), primary_key=True)
    owner_id: Mapped[str | None] = C(String(64), nullable=True)
    lease_expires_at = timecol()
    last_heartbeat_at = timecol()
    last_cycle_ok_at = timecol()
    last_error_code: Mapped[str | None] = C(String(48), nullable=True)
    last_batch_sent: Mapped[int] = C(Integer, nullable=False, default=0)
    cycles_total: Mapped[int] = C(Integer, nullable=False, default=0)


class BridgeRequest(Base):
    __tablename__ = "lifeline_bridge_requests"
    id = pk()
    kind: Mapped[str] = C(String(24), nullable=False)
    record_id: Mapped[str] = C(String(64), index=True, nullable=False)
    caller_ref: Mapped[str] = C(String(64), nullable=False)
    idempotency_key: Mapped[str] = C(String(80), unique=True, nullable=False)
    provider_ref: Mapped[str | None] = C(String(96), nullable=True)
    status: Mapped[str] = C(String(24), nullable=False, default="REQUESTED", index=True)
    error_code: Mapped[str | None] = C(String(48), nullable=True)
    created_at: Mapped[datetime] = C(DateTime(timezone=True), default=now, nullable=False)
    updated_at: Mapped[datetime] = C(DateTime(timezone=True), default=now, nullable=False)


TABLES = [
    t.__table__ for t in (Access, Donor, Case, Invite, Lot, Hold, Ride, BankOffer, WorkerState, BridgeRequest)
]
