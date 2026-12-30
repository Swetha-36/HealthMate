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
from sqlalchemy import Column as C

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
    bank = C(String(64))
    pharmacy = C(String(64))
    lat = C(Float)
    lon = C(Float)


class Donor(Base):
    __tablename__ = "lifeline_donors"
    user_id = pk()
    group = C(String(4), nullable=False)
    active = C(Boolean, default=False)
    lat = C(Float)
    lon = C(Float)
    location = C(geo_point_type())
    last = C(String(10))
    until = timecol()
    proof = C(Text)
    device = C(Text)
    device_installation_id = C(String(64), nullable=True)
    device_updated_at = timecol()
    refreshed = timecol()
    __table_args__ = (Index("ix_life_donor_geo", "location", postgresql_using="gist"),)


class Case(Base):
    __tablename__ = "lifeline_cases"
    id = pk()
    owner = ref()
    member = C(String(64))
    bank = C(
        String(64),
        ForeignKey("hospitals.id", name="fk_lifeline_cases_bank"),
        index=True,
        nullable=False,
    )
    group = C(String(4))
    product = C(String(24))
    units = C(Integer)
    filled = C(Integer, default=0)
    critical = C(Boolean)
    ward = C(String(100))
    proof = C(Text)
    state = C(String(24), index=True)
    reason = C(String(300))
    opened = C(DateTime(timezone=True), default=now)
    verified = timecol()
    expires = timecol()
    ring = C(Integer, default=0)
    nonce = C(String(80))
    __table_args__ = (
        UniqueConstraint("owner", "nonce"),
        CheckConstraint("units > 0 AND filled BETWEEN 0 AND units", name="filled_bounds"),
    )


class Invite(Base):
    __tablename__ = "lifeline_invites"
    id = pk()
    case_id = C(
        String(64),
        ForeignKey("lifeline_cases.id", ondelete="CASCADE", name="fk_lifeline_invites_case_id"),
        index=True,
        nullable=False,
    )
    donor = ref()
    distance = C(Float)
    state = C(String(24), default="OFFERED")
    token = C(String(80), unique=True)
    sent = timecol()
    delivery_state = C(String(24), nullable=False, default="QUEUED", index=True)
    delivery_attempts = C(Integer, nullable=False, default=0)
    next_attempt_at = timecol()
    lease_owner = C(String(64), nullable=True)
    lease_expires_at = timecol()
    provider_ticket_id = C(String(96), nullable=True)
    last_error_code = C(String(48), nullable=True)
    receipt_checked_at = timecol()
    __table_args__ = (UniqueConstraint("case_id", "donor"),)


class Lot(Base):
    __tablename__ = "lifeline_lots"
    id = pk()
    pharmacy = C(
        String(64),
        ForeignKey("pharmacy_partners.id", name="fk_lifeline_lots_pharmacy"),
        index=True,
        nullable=False,
    )
    name = C(String(128))
    salt = C(String(128))
    strength = C(String(64))
    batch = C(String(64))
    expiry = C(String(10))
    count = C(Integer)
    observed = timecol()
    version = C(Integer, default=1)
    blocked = C(Boolean, default=False)
    __table_args__ = (
        UniqueConstraint("pharmacy", "name", "strength", "batch"),
        CheckConstraint("count >= 0", name="stock_bounds"),
    )


class Hold(Base):
    __tablename__ = "lifeline_holds"
    id = pk()
    owner = ref()
    lot = C(
        String(64),
        ForeignKey("lifeline_lots.id", ondelete="CASCADE", name="fk_lifeline_holds_lot"),
        index=True,
        nullable=False,
    )
    units = C(Integer, nullable=False)
    expires = timecol()
    state = C(String(24), default="HELD")
    nonce = C(String(80))
    __table_args__ = (
        UniqueConstraint("owner", "nonce"),
        CheckConstraint("units > 0", name="hold_positive"),
    )


class Ride(Base):
    __tablename__ = "lifeline_rides"
    id = pk()
    incident = C(
        String(64),
        ForeignKey("emergency_requests.id", name="fk_lifeline_rides_incident"),
        unique=True,
        nullable=True,
    )
    fleet = C(String(30))
    bed = timecol()
    bed_site = C(String(64))
    handover_code = C(String(24), nullable=True)
    created = C(DateTime(timezone=True), default=now)


class BankOffer(Base):
    __tablename__ = "lifeline_bank_offers"
    id = pk()
    case_id = C(
        String(64),
        ForeignKey("lifeline_cases.id", ondelete="CASCADE", name="fk_lifeline_bank_offers_case_id"),
        index=True,
        nullable=False,
    )
    bank = C(
        String(64),
        ForeignKey("hospitals.id", name="fk_lifeline_bank_offers_bank"),
        index=True,
        nullable=False,
    )
    units = C(Integer, default=0)
    expires = timecol()
    __table_args__ = (UniqueConstraint("case_id", "bank"),)


class WorkerState(Base):
    __tablename__ = "lifeline_worker_state"
    name = C(String(48), primary_key=True)
    owner_id = C(String(64), nullable=True)
    lease_expires_at = timecol()
    last_heartbeat_at = timecol()
    last_cycle_ok_at = timecol()
    last_error_code = C(String(48), nullable=True)
    last_batch_sent = C(Integer, nullable=False, default=0)
    cycles_total = C(Integer, nullable=False, default=0)


class BridgeRequest(Base):
    __tablename__ = "lifeline_bridge_requests"
    id = pk()
    kind = C(String(24), nullable=False)
    record_id = C(String(64), index=True, nullable=False)
    caller_ref = C(String(64), nullable=False)
    idempotency_key = C(String(80), unique=True, nullable=False)
    provider_ref = C(String(96), nullable=True)
    status = C(String(24), nullable=False, default="REQUESTED", index=True)
    error_code = C(String(48), nullable=True)
    created_at = C(DateTime(timezone=True), default=now, nullable=False)
    updated_at = C(DateTime(timezone=True), default=now, nullable=False)


TABLES = [
    t.__table__
    for t in (Access, Donor, Case, Invite, Lot, Hold, Ride, BankOffer, WorkerState, BridgeRequest)
]
