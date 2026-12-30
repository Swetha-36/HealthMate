"""Scoped emergency coordination for HealthMate."""

import base64
import hashlib
import json
import secrets
from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import (
    AuthPrincipal,
    UserRole,
    get_current_user,
    require_roles,
)
from app.core.rate_limit import limiter
from app.core.security import decrypt_sensitive_json, encrypt_sensitive_json
from app.db.session import get_db
from app.db.spatial import haversine_km, to_wkt_point
from app.models.domain import (
    Ambulance,
    EmergencyRequest,
    FamilyAccessPermission,
    Hospital,
    HospitalBed,
    Medicine,
    Patient,
)
from app.models.lifeline import (
    Access,
    BankOffer,
    Case,
    Donor,
    Hold,
    Invite,
    Lot,
    Ride,
    now,
)
from app.models.pharmacy import PharmacyPartner
from app.routers.emergency import _broadcast_sos_update
from app.schemas.emergency_ambulance import EmergencyTriggerRequest
from app.services.emergency_service import build_tracking_snapshot, create_emergency_sos
from app.services.lifeline import active, banks, close, expand, utc
from app.services.lifeline_bridge import (
    BridgeKind,
    apply_bridge_webhook_status,
    is_bridge_enabled,
    request_masked_call,
    verify_bridge_webhook_signature,
)
from app.services.lifeline_ops import collect_lifeline_metrics
from app.services.serializers import log_audit
from app.tasks.celery_app import schedule_sos_escalation_check

router = APIRouter(prefix="/lifeline", tags=["Lifeline"])
DB = Annotated[Session, Depends(get_db)]
Actor = Annotated[AuthPrincipal, Depends(get_current_user)]
Member = Annotated[AuthPrincipal, Depends(require_roles(UserRole.PATIENT))]
Group = Literal["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)


class Point(Body):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class Signup(Point):
    group: Group
    available: bool
    last: date | None = None
    proof: str | None = Field(None, max_length=2800000)
    device: str | None = Field(None, max_length=300)
    installationId: str | None = Field(None, max_length=64)


class Need(Body):
    bank: str
    group: Group
    product: Literal["PRBC", "SDP", "Whole blood", "FFP"]
    units: int = Field(ge=1, le=100)
    critical: bool = False
    ward: str = Field("", max_length=100)
    proof: str | None = Field(None, max_length=2800000)
    member: str | None = None
    direct: bool = False
    nonce: str = Field(min_length=12, max_length=80)


class Change(Body):
    action: Literal[
        "verify",
        "reject",
        "close",
        "accept",
        "decline",
        "withdraw",
        "scan",
        "donated",
        "defer",
        "reserve",
        "receive",
        "release",
        "revalidate",
    ]
    reason: str = Field("", max_length=300)
    token: str = Field("", max_length=90)
    units: int = Field(1, ge=1, le=100)
    until: date | None = None
    bank: str | None = None
    minutes: int = Field(30, ge=1, le=120)


def check(ok, msg="Access denied", code=403):
    if not ok:
        raise HTTPException(code, msg)


def proof_data(s):
    if not s:
        return None
    try:
        b = base64.b64decode(s, validate=True)
    except ValueError:
        raise HTTPException(422, "Invalid photograph") from None
    check(
        b.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n")) and len(b) <= 2097152,
        "Choose a JPEG or PNG under 2 MB.",
        422,
    )
    return encrypt_sensitive_json({"image": s})


def audit(db, u, action, ident):
    log_audit(db, "lifeline", ident, u.sub, u.role.value, action, {})


def access(db, u):
    a = db.get(Access, u.sub)
    if a and a.bank and a.bank != u.linked_hospital_id:
        raise HTTPException(403, "Facility assignment changed")
    return a


def members(db, u):
    if not u.linked_patient_id:
        return {}
    rows = (
        db.query(Patient)
        .join(FamilyAccessPermission, FamilyAccessPermission.patient_id == Patient.id)
        .filter(
            FamilyAccessPermission.caregiver_user_id == u.sub,
            FamilyAccessPermission.invitation_status == "Active",
            FamilyAccessPermission.can_manage_appointments.is_(True),
            FamilyAccessPermission.can_view_records.is_(True),
            Patient.deleted_at.is_(None),
        )
        .all()
    )
    return {p.id: p.full_name for p in rows}


def allowed(db, u, c):
    return c.owner == u.sub and (
        not c.member or c.member == u.linked_patient_id or c.member in members(db, u)
    )


def desk(db, u):
    a = access(db, u)
    return a.bank if a and u.role == UserRole.HOSPITAL_ADMIN else None


def _masked_enabled() -> bool:
    return is_bridge_enabled()


def _dispatch_bridge(db: Session, kind: BridgeKind, record: str, caller: str, deadline) -> dict:
    return request_masked_call(
        db,
        kind=kind,
        record_id=record,
        caller_ref=caller,
        expires_at=utc(deadline),
    )


@router.post("/donor")
def register(p: Signup, u: Member, db: DB):
    t = now()
    check(not p.last or p.last <= t.date(), "Future donation date", 422)
    d = db.get(Donor, u.sub, with_for_update=True) or Donor(user_id=u.sub)
    if p.available and d.group and d.group != p.group:
        check(
            not db.query(Invite).filter_by(donor=u.sub, state="CHECKED_IN").first(),
            "Complete the desk review first",
            409,
        )
    if not p.available or d.group != p.group:
        db.query(Invite).filter(Invite.donor == u.sub, Invite.state.in_(["OFFERED", "ACCEPTED"])).update(
            {
                "state": "WITHDRAWN",
                "token": None,
                "delivery_state": "CANCELLED",
                "lease_owner": None,
                "lease_expires_at": None,
                "next_attempt_at": None,
            }
        )
    if p.available and d.group and d.group != p.group:
        d.proof = None
    d.group = p.group
    d.lat = p.lat
    d.lon = p.lon
    d.location = to_wkt_point(p.lat, p.lon)
    if p.last:
        d.last = max(d.last or "", p.last.isoformat())
    d.active = p.available
    d.refreshed = t
    if p.proof:
        d.proof = proof_data(p.proof)
    if p.available and d.until:
        check(utc(d.until) <= t, "Await the bank review date", 409)
    had_device = bool(d.device)
    d.device = None
    d.device_installation_id = None
    if p.device and p.available:
        check(
            p.device.startswith(("ExponentPushToken[", "ExpoPushToken[")),
            "Invalid notification token",
            422,
        )
        d.device = encrypt_sensitive_json({"token": p.device})
        d.device_installation_id = p.installationId
        d.device_updated_at = t
    elif had_device:
        d.device_updated_at = t
    if not p.available:
        d.device = None
        d.device_installation_id = None
        d.location = None
        d.lat = None
        d.lon = None
    db.add(d)
    audit(db, u, "DONOR_PREFERENCES", u.sub)
    db.commit()
    return {"ok": True}


@router.post("/cases")
def create(p: Need, u: Actor, db: DB):
    check(any(b.id == p.bank for b in banks(db)), "Choose a verified bank", 422)
    if p.direct:
        check(desk(db, u) == p.bank and bool(p.ward))
    else:
        check(u.role == UserRole.PATIENT and (not p.member or p.member in members(db, u)))
        check(p.proof, "A requisition photo is required", 422)
    existing = db.query(Case).filter_by(owner=u.sub, nonce=p.nonce).first()
    if existing:
        return {"id": existing.id}
    c = Case(
        owner=u.sub,
        bank=p.bank,
        group=p.group,
        product=p.product,
        units=p.units,
        critical=p.critical,
        ward=p.ward,
        member=p.member,
        proof=proof_data(p.proof),
        state="PENDING",
        nonce=p.nonce,
    )
    db.add(c)
    db.flush()
    if p.direct:
        verify(db, c)
    audit(db, u, "ISSUE" if p.direct else "SUBMIT", c.id)
    db.commit()
    return {"id": c.id}


def verify(db, c):
    sites = {b.id: b for b in banks(db)}
    check(c.bank in sites, "Bank unavailable", 409)
    c.verified = now()
    c.expires = c.verified + timedelta(hours=2)
    c.state = "VERIFIED"
    expand(db, c, sites, c.verified)


@router.get("/cases/{cid}/proof")
def evidence(cid: str, u: Actor, db: DB):
    c = db.get(Case, cid)
    if not (c and (allowed(db, u, c) or desk(db, u) == c.bank)):
        raise HTTPException(403, "Access denied")
    audit(db, u, "PROOF_VIEW", cid)
    db.commit()
    return decrypt_sensitive_json(c.proof) or {}


@router.post("/cases/{cid}")
def change(cid: str, p: Change, u: Actor, db: DB):
    c = db.get(Case, cid, with_for_update=True)
    if not (c):
        raise HTTPException(404, "Unknown case")
    if c.units is None or c.filled is None:
        raise HTTPException(409, "Incomplete unit counts")
    a = p.action
    t = now()
    bank = desk(db, u)
    accepted_token = None
    if a in ("accept", "decline", "withdraw"):
        i = db.query(Invite).filter_by(case_id=cid, donor=u.sub).with_for_update().first()
        if not (i and u.role == UserRole.PATIENT):
            raise HTTPException(403, "Access denied")
        check(c.state == "VERIFIED" and utc(c.expires) > t, "Request expired", 409)
        if a == "accept":
            d = db.get(Donor, u.sub, with_for_update=True)
            check(
                d is not None and active(d, t) and d.group == c.group and i.state in ("OFFERED", "ACCEPTED"),
                "Invitation unavailable",
                409,
            )
            i.state = "ACCEPTED"
            i.token = i.token or secrets.token_urlsafe(18)
            accepted_token = i.token
        else:
            check(
                i.state == ("ACCEPTED" if a == "withdraw" else "OFFERED"),
                "Offer changed",
                409,
            )
            i.state = "WITHDRAWN" if a == "withdraw" else "DECLINED"
            i.token = None
            i.delivery_state = "CANCELLED"
            i.lease_owner = None
            i.lease_expires_at = None
            i.next_attempt_at = None
    elif a in ("reserve", "release"):
        o = db.query(BankOffer).filter_by(case_id=cid, bank=bank).first()
        if not (bank and o):
            raise HTTPException(403, "Access denied")
        check(c.state == "VERIFIED" and utc(c.expires) > t, "Case inactive", 409)
        other = (
            db.query(func.sum(BankOffer.units))
            .filter(BankOffer.case_id == cid, BankOffer.bank != bank, BankOffer.expires > t)
            .scalar()
            or 0
        )
        check(
            a == "release" or p.units + other + c.filled <= c.units,
            "Units already covered",
            409,
        )
        o.units = p.units if a == "reserve" else 0
        o.expires = min(utc(c.expires), t + timedelta(minutes=p.minutes))
    else:
        check(bank == c.bank)
        if a == "revalidate" and c.state == "VERIFIED" and utc(c.expires) <= t:
            close(db, c, "EXPIRED")
        if a in ("verify", "revalidate"):
            check(
                c.state == ("PENDING" if a == "verify" else "EXPIRED"),
                "Case changed",
                409,
            )
            verify(db, c)
        elif a == "reject":
            check(
                c.state == "PENDING" and p.reason,
                "Provide a reason for the pending request",
                409,
            )
            c.reason = p.reason
            close(db, c, "REJECTED")
        elif a == "close":
            check(
                c.state in ("VERIFIED", "EXPIRED") and p.reason,
                "Enter a closure reason",
                409,
            )
            c.reason = p.reason
            close(db, c, "CLOSED")
        else:
            check(c.state == "VERIFIED" and utc(c.expires) > t, "Request inactive", 409)
            if a == "receive":
                o = db.query(BankOffer).filter_by(case_id=cid, bank=p.bank).first()
                if not (o and o.units and utc(o.expires) > t):
                    raise HTTPException(409, "Reservation expired")
                c.filled += o.units
                o.units = 0
            else:
                check(bool(p.token), "Check-in code required", 422)
                i = db.query(Invite).filter_by(case_id=cid, token=p.token).with_for_update().first()
                if not (i):
                    raise HTTPException(409, "Invalid check-in code")
                if a == "scan":
                    check(i.state == "ACCEPTED", "Already checked in", 409)
                    i.state = "CHECKED_IN"
                    i.token = secrets.token_urlsafe(18)
                else:
                    check(i.state == "CHECKED_IN", "Donor not checked in", 409)
                    if a == "donated" and p.until is None:
                        cooldown_days = 14 if c.product == "SDP" else 90
                        review_dt = t + timedelta(days=cooldown_days)
                    else:
                        if p.until is None or p.until <= t.date():
                            raise HTTPException(422, "Bank must record a future review date")
                        review_dt = t.replace(year=p.until.year, month=p.until.month, day=p.until.day)
                    d = db.get(Donor, i.donor, with_for_update=True)
                    if not d:
                        raise HTTPException(409, "Donor unavailable")
                    d.active = False
                    d.until = review_dt
                    i.state = a.upper()
                    i.token = None
                    if a == "donated":
                        d.last = t.date().isoformat()
                        reserved = (
                            db.query(func.sum(BankOffer.units))
                            .filter(BankOffer.case_id == cid, BankOffer.expires > t)
                            .scalar()
                            or 0
                        )
                        check(
                            c.filled + reserved + p.units <= c.units,
                            "Check reserved units first",
                            409,
                        )
                        c.filled += p.units
            if c.filled >= c.units:
                db.flush()
                close(db, c, "FULFILLED")
    audit(db, u, a.upper(), cid)
    db.commit()
    if a == "accept":
        return {"state": c.state, "token": accepted_token}
    return {"state": c.state}


@router.get("/inbox")
def inbox(u: Member, db: DB):
    t = now()
    masked = _masked_enabled()
    d = db.get(Donor, u.sub)
    if d is None or not active(d, t):
        return {"alerts": [], "masked": masked}
    rows = (
        db.query(Invite, Case, Hospital.name)
        .join(Case, Case.id == Invite.case_id)
        .join(Hospital, Hospital.id == Case.bank)
        .filter(
            Invite.donor == u.sub,
            Invite.state == "OFFERED",
            Case.state == "VERIFIED",
            Case.expires > t,
            Case.group == d.group,
        )
        .order_by(Case.opened.desc())
        .limit(10)
        .all()
    )
    return {
        "alerts": [
            dict(
                id=c.id,
                group=c.group,
                product=c.product,
                units=(c.units or 0) - (c.filled or 0),
                expires=utc(c.expires),
                bank=name,
                state=i.state,
                distance=i.distance,
            )
            for i, c, name in rows
        ],
        "masked": masked,
    }


@router.get("/board")
def board(u: Actor, db: DB):
    t = now()
    a = access(db, u)
    bank = desk(db, u)
    d = db.get(Donor, u.sub)
    bank_objs = {b.id: b for b in banks(db)}
    sites = {bid: b.name for bid, b in bank_objs.items()}
    family = members(db, u)
    own = Case.owner == u.sub
    if bank:
        own = or_(
            own,
            Case.bank == bank,
            Case.id.in_(db.query(BankOffer.case_id).filter_by(bank=bank)),
        )
    cases = db.query(Case).filter(own).order_by(Case.opened.desc()).all()
    ids = [c.id for c in cases]
    invitations = db.query(Invite).filter(Invite.case_id.in_(ids)).all()
    offers = (
        db.query(BankOffer)
        .filter(BankOffer.case_id.in_(ids), BankOffer.expires > t, BankOffer.units > 0)
        .all()
    )
    result = []
    for c in cases:
        staff = c.bank == bank
        external = not staff and c.owner != u.sub
        if not external and not staff and c.member and c.member not in family:
            continue
        state = "EXPIRED" if c.state == "VERIFIED" and utc(c.expires) <= t else c.state
        if external and state != "VERIFIED":
            continue
        inv = [i for i in invitations if i.case_id == c.id]
        accepted_invites = [i for i in inv if i.state in ("ACCEPTED", "CHECKED_IN")]
        can_see_donors = c.owner == u.sub or staff
        result.append(
            dict(
                id=c.id,
                bank=sites.get(c.bank, "Bank unavailable"),
                group=c.group,
                product=c.product,
                units=c.units,
                filled=c.filled,
                state=state,
                staff=staff,
                external=external,
                reason=None if external else c.reason,
                ward=None if external else c.ward,
                critical=c.critical,
                ring=c.ring,
                expires=utc(c.expires),
                proof=bool(c.proof) and not external,
                notified=len(inv),
                accepted=len(accepted_invites),
                donors=[
                    dict(alias=f"Donor #{idx + 1}", distance=i.distance, state=i.state)
                    for idx, i in enumerate(accepted_invites)
                ]
                if can_see_donors
                else [],
                checks=[i.token for i in inv if staff and i.state == "CHECKED_IN"],
                offers=[
                    dict(
                        bank=o.bank,
                        name=sites.get(o.bank),
                        units=o.units,
                        expires=o.expires,
                        mine=o.bank == bank,
                    )
                    for o in offers
                    if o.case_id == c.id and (not external or o.bank == bank)
                ],
            )
        )
    alerts = []
    if d is not None and active(d, t):
        for i, c in (
            db.query(Invite, Case)
            .join(Case, Case.id == Invite.case_id)
            .filter(
                Invite.donor == u.sub,
                Invite.state.in_(["OFFERED", "ACCEPTED", "CHECKED_IN"]),
                Case.state == "VERIFIED",
                Case.expires > t,
                Case.group == d.group,
            )
        ):
            alerts.append(
                dict(
                    id=c.id,
                    bank=sites.get(c.bank),
                    group=c.group,
                    product=c.product,
                    units=(c.units or 0) - (c.filled or 0),
                    distance=i.distance,
                    state=i.state,
                    token=i.token if i.state == "ACCEPTED" else None,
                    expires=utc(c.expires),
                )
            )
    radar = []
    if bank_objs:
        radar_candidates = (
            db.query(Case)
            .filter(
                Case.state == "VERIFIED",
                Case.expires > t,
                Case.filled < Case.units,
                Case.bank.in_(list(bank_objs.keys())),
            )
            .order_by(Case.critical.desc(), Case.opened.desc())
            .all()
        )
        has_donor_loc = bool(d and d.lat is not None and d.lon is not None)
        for c in radar_candidates:
            bobj = bank_objs.get(c.bank)
            if not bobj:
                continue
            dist = None
            if has_donor_loc and d is not None:
                raw_dist = haversine_km(d.lat, d.lon, bobj.latitude, bobj.longitude)
                if raw_dist is None or raw_dist > 5.0:
                    continue
                dist = round(raw_dist, 1)
            radar.append(
                dict(
                    id=c.id,
                    bank=sites.get(c.bank),
                    group=c.group,
                    product=c.product,
                    remaining=(c.units or 0) - (c.filled or 0),
                    critical=c.critical,
                    distance=dist,
                )
            )
            if len(radar) >= 5:
                break
    return dict(
        banks=sites,
        family=family,
        desk=bank,
        pharmacy=a.pharmacy if a else None,
        cases=result,
        alerts=alerts,
        radar=radar,
        donor=dict(
            group=d.group,
            last=d.last,
            available=bool(active(d, t)),
            until=utc(d.until),
            deferred=bool(d.until and utc(d.until) > t),
            proof=bool(d.proof),
            lat=d.lat,
            lon=d.lon,
        )
        if d
        else None,
        masked=_masked_enabled(),
    )


class StockEntry(Body):
    name: str = Field(min_length=1, max_length=128)
    salt: str = Field(min_length=1, max_length=128)
    strength: str = Field(min_length=1, max_length=64)
    batch: str = Field(min_length=1, max_length=64)
    expiry: date
    count: int = Field(ge=0, le=100000)


class Count(Body):
    id: str
    version: int
    count: int = Field(ge=0, le=100000)


class Reserve(Body):
    id: str
    version: int
    units: int = Field(ge=1, le=1000)
    nonce: str = Field(min_length=12, max_length=80)


def shop(db, u):
    a = access(db, u)
    check(a and a.pharmacy)
    return a.pharmacy


def held(db, ids, t):
    return dict(
        db.query(Hold.lot, func.sum(Hold.units))
        .filter(Hold.lot.in_(ids), Hold.state == "HELD", Hold.expires > t)
        .group_by(Hold.lot)
        .all()
    )


@router.get("/stock")
def stock(u: Actor, db: DB, staff: bool = False):
    t = now()
    q = (
        db.query(Lot, PharmacyPartner)
        .join(PharmacyPartner, Lot.pharmacy == PharmacyPartner.id)
        .filter(PharmacyPartner.is_active.is_(True))
    )
    if staff:
        q = q.filter(Lot.pharmacy == shop(db, u))
    else:
        check(u.role == UserRole.PATIENT)
    rows = q.all()
    remaining = held(db, [lot.id for lot, _ in rows], t)
    coords = {
        r.pharmacy: [r.lat, r.lon]
        for r in db.query(Access).filter(
            Access.pharmacy.isnot(None), Access.lat.isnot(None), Access.lon.isnot(None)
        )
    }
    holds = db.query(Hold).filter(Hold.state == "HELD", Hold.expires > t)
    if staff:
        holds = holds.filter(Hold.lot.in_([lot.id for lot, _ in rows]))
    else:
        holds = holds.filter(Hold.owner == u.sub)
    return dict(
        items=[
            dict(
                id=lot.id,
                store=s.name,
                area=s.area,
                coordinates=coords.get(s.id),
                always=s.is_24x7,
                name=lot.name,
                salt=lot.salt,
                strength=lot.strength,
                batch=lot.batch if staff else None,
                expiry=lot.expiry,
                count=lot.count if staff else None,
                available=max(0, lot.count - remaining.get(lot.id, 0)) if not lot.blocked else 0,
                blocked=lot.blocked,
                version=lot.version,
                observed=utc(lot.observed),
                stale=utc(lot.observed) <= t - timedelta(minutes=15),
            )
            for lot, s in rows
            if staff or (not lot.blocked and lot.expiry > t.date().isoformat())
        ],
        holds=[dict(id=h.id, lot=h.lot, units=h.units, expires=h.expires) for h in holds.all()],
        masked=_masked_enabled(),
    )


@router.post("/stock")
def add(p: StockEntry, u: Actor, db: DB):
    site = shop(db, u)
    check(p.expiry > now().date(), "Expiry must be in the future", 422)
    check(
        not db.query(Lot).filter_by(pharmacy=site, name=p.name, strength=p.strength, batch=p.batch).first(),
        "Use the existing lot",
        409,
    )
    lot = Lot(**p.model_dump(mode="json"), pharmacy=site, observed=now())
    db.add(lot)
    db.flush()
    audit(db, u, "ADD_LOT", lot.id)
    db.commit()
    return {"id": lot.id}


@router.post("/stock/count")
def count(p: list[Count], u: Actor, db: DB):
    site = shop(db, u)
    t = now()
    changes = {x.id: x for x in p}
    check(0 < len(p) == len(changes) <= 500, "Select distinct lots", 422)
    lots = (
        db.query(Lot)
        .filter(Lot.id.in_(changes.keys()), Lot.pharmacy == site)
        .order_by(Lot.id)
        .with_for_update()
        .all()
    )
    check(len(lots) == len(p))
    reserved = held(db, list(changes), t)
    for lot in lots:
        item = changes[lot.id]
        check(lot.version == item.version, "Stock changed. Refresh first.", 409)
        lot.count = item.count
        lot.observed = t
        lot.blocked = lot.count < reserved.get(lot.id, 0)
        if lot.version is None:
            raise HTTPException(409, "Missing stock version")
        lot.version += 1
        audit(db, u, "QUARANTINE" if lot.blocked else "STOCK_COUNT", lot.id)
    db.commit()
    return {"ok": True}


@router.post("/holds")
def reserve(p: Reserve, u: Member, db: DB):
    t = now()
    lot = db.get(Lot, p.id, with_for_update=True)
    if not (lot):
        raise HTTPException(404, "Unknown lot")
    h = db.query(Hold).filter_by(owner=u.sub, nonce=p.nonce).first()
    if h:
        check(
            h.lot == p.id and h.units == p.units and h.state == "HELD" and utc(h.expires) > t,
            "Previous reservation changed",
            409,
        )
        return {"id": h.id, "expires": h.expires}
    partner = db.get(PharmacyPartner, lot.pharmacy)
    check(
        partner
        and partner.is_active
        and lot.count is not None
        and lot.expiry is not None
        and lot.version == p.version
        and not lot.blocked
        and lot.expiry > t.date().isoformat()
        and utc(lot.observed) > t - timedelta(minutes=15)
        and p.units + held(db, [lot.id], t).get(lot.id, 0) <= lot.count,
        "Unavailable or stale stock. Refresh before reserving.",
        409,
    )
    h = Hold(
        owner=u.sub,
        nonce=p.nonce,
        lot=lot.id,
        units=p.units,
        expires=t + timedelta(minutes=10),
    )
    if lot.version is None:
        raise HTTPException(409, "Missing stock version")
    lot.version += 1
    db.add(h)
    db.flush()
    audit(db, u, "HOLD", h.id)
    db.commit()
    return {"id": h.id, "expires": h.expires}


@router.post("/holds/{hid}/release")
def release(hid: str, u: Actor, db: DB):
    h = db.get(Hold, hid, with_for_update=True)
    lot = db.get(Lot, h.lot) if h and h.owner != u.sub else None
    if not h or (h.owner != u.sub and (not lot or lot.pharmacy != shop(db, u))):
        raise HTTPException(403, "Access denied")
    if h.state == "HELD":
        h.state = "RELEASED"
        audit(db, u, "RELEASE", hid)
        db.commit()
    return {"ok": True}


class Receipt(Body):
    receipt: str = Field(min_length=32, max_length=96)


@router.post("/bridge/webhook")
@limiter.limit("60/minute")
async def bridge_webhook(request: Request, db: DB):
    raw_body = await request.body()
    verify_bridge_webhook_signature(
        raw_body,
        request.headers.get("X-Lifeline-Timestamp"),
        request.headers.get("X-Lifeline-Signature"),
    )
    try:
        payload = json.loads(raw_body.decode("utf-8"))
        if not isinstance(payload, dict):
            raise ValueError("Not an object")
    except Exception:
        raise HTTPException(422, "Invalid webhook payload") from None
    return apply_bridge_webhook_status(
        db,
        request_id=payload.get("requestId") or payload.get("request_id"),
        provider_ref=payload.get("providerRef") or payload.get("provider_ref") or payload.get("callId"),
        next_status=str(payload.get("status") or ""),
        error_code=payload.get("errorCode") or payload.get("error_code"),
    )


@router.post("/bridge/ambulance")
@limiter.limit("5/minute")
def bridge_ambulance(request: Request, p: Receipt, db: DB):
    t = now()
    r = db.get(Ride, lookup(p.receipt))
    if not (r and r.incident and utc(r.created) > t - timedelta(hours=24)):
        raise HTTPException(404, "Receipt unknown or expired")
    s = db.get(EmergencyRequest, r.incident)
    if not (s and s.status not in ("CANCELLED", "PATIENT_ARRIVED") and s.assigned_ambulance_id):
        raise HTTPException(409, "No active ambulance assigned")
    deadline = utc(r.created) + timedelta(hours=24)
    res = _dispatch_bridge(db, "ambulance", s.id, r.id[:12], deadline)
    log_audit(db, "lifeline", s.id, "guest", "PATIENT", "BRIDGE_REQUESTED", {})
    db.commit()
    return res


@router.post("/bridge/{kind}/{ident}")
def bridge(kind: Literal["donor", "pharmacy", "requester"], ident: str, u: Member, db: DB):
    t = now()
    if kind == "donor":
        i = db.query(Invite).filter_by(case_id=ident, donor=u.sub, state="ACCEPTED").first()
        c = db.get(Case, ident)
        if not (i and c and c.state == "VERIFIED" and utc(c.expires) > t):
            raise HTTPException(403, "Access denied")
        deadline = c.expires
    elif kind == "requester":
        c = db.get(Case, ident)
        if not (c and allowed(db, u, c)):
            raise HTTPException(403, "Access denied")
        check(c.state == "VERIFIED" and utc(c.expires) > t, "Request inactive", 409)
        accepted = (
            db.query(Invite)
            .filter(Invite.case_id == ident, Invite.state.in_(["ACCEPTED", "CHECKED_IN"]))
            .first()
        )
        check(accepted, "No accepted donors yet", 409)
        deadline = c.expires
    else:
        h = db.get(Hold, ident)
        if not (h and h.owner == u.sub and h.state == "HELD" and utc(h.expires) > t):
            raise HTTPException(403, "Access denied")
        deadline = h.expires
    res = _dispatch_bridge(db, kind, ident, u.sub, deadline)
    audit(db, u, "BRIDGE_REQUESTED", ident)
    db.commit()
    return res


class Dispatch(Receipt, Point):
    fleet: Literal["BLS", "ALS", "ICU", "NICU/PICU"]
    landmark: str = Field(min_length=2, max_length=160)


def lookup(receipt):
    return hashlib.sha256(receipt.encode()).hexdigest()


def snapshot(db, r):
    check(
        r and r.incident and utc(r.created) > now() - timedelta(hours=24),
        "Receipt unknown or expired",
        404,
    )
    s = db.get(EmergencyRequest, r.incident)
    check(s, "Incident unavailable", 404)
    amb = db.get(Ambulance, s.assigned_ambulance_id) if s.assigned_ambulance_id else None
    hospital = db.get(Hospital, s.assigned_hospital_id) if s.assigned_hospital_id else None
    active_bed = bool(r.bed_site == s.assigned_hospital_id and r.bed and utc(r.bed) > now())
    return dict(
        id=s.id,
        state=s.status,
        fleet=r.fleet,
        pickup={"latitude": s.latitude, "longitude": s.longitude},
        vehicle=amb.vehicle_number if amb else None,
        crew=amb.driver_name if amb else None,
        actualClass=amb.category if amb else None,
        lat=amb.current_latitude if amb else None,
        lon=amb.current_longitude if amb else None,
        last=utc(amb.last_location_at) if amb else None,
        eta=build_tracking_snapshot(db, s, None)["etaMinutes"] if amb else None,
        site=hospital.name if hospital else None,
        bed=utc(r.bed) if active_bed else None,
        handoverCode=r.handover_code if active_bed else None,
        masked=_masked_enabled(),
    )


@router.post("/transport")
@limiter.limit("5/minute")
async def dispatch(request: Request, p: Dispatch, db: DB):
    k = lookup(p.receipt)
    r = db.get(Ride, k)
    if r:
        return snapshot(db, r)
    r = Ride(id=k, fleet=p.fleet)
    db.add(r)
    from sqlalchemy.exc import IntegrityError

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        return snapshot(db, db.get(Ride, k))
    guest = AuthPrincipal(
        sub="guest_" + secrets.token_hex(12),
        email="",
        role=UserRole.PATIENT,
        full_name="Guest caller",
    )
    s = create_emergency_sos(
        db,
        guest,
        EmergencyTriggerRequest(
            latitude=p.lat,
            longitude=p.lon,
            patientLocationText=p.landmark,
            emergencyType=p.fleet + " requested",
        ),
        commit=False,
        transport_only=True,
    )
    # Only offer a matching staffed unit; crew acceptance remains explicit.
    categories = {
        "BLS": "Basic Life Support",
        "ALS": "Advanced Life Support",
        "ICU": "ICU Mobile Unit",
        "NICU/PICU": "NICU/PICU",
    }
    if s.assigned_hospital_id:
        amb = (
            db.query(Ambulance)
            .filter_by(
                hospital_id=s.assigned_hospital_id,
                category=categories[p.fleet],
                availability_status="Available",
            )
            .filter(Ambulance.staff_user_id.isnot(None))
            .order_by(Ambulance.id)
            .with_for_update(skip_locked=True)
            .first()
        )
        if amb:
            from app.models.domain import AmbulanceAssignment, EmergencyNotification
            from app.services.serializers import create_id

            amb.availability_status = "Dispatched"
            s.assigned_ambulance_id = amb.id
            s.status = "AMBULANCE_ASSIGNED"
            db.add(
                AmbulanceAssignment(
                    id=create_id("ambas"),
                    emergency_request_id=s.id,
                    ambulance_id=amb.id,
                    hospital_id=s.assigned_hospital_id,
                    staff_user_id=amb.staff_user_id,
                    status="Assigned",
                )
            )
            db.add(
                EmergencyNotification(
                    id=create_id("enotif"),
                    emergency_request_id=s.id,
                    target_role="AMBULANCE_STAFF",
                    target_entity_id=amb.id,
                    recipient_user_id=amb.staff_user_id,
                    title="Transport requested",
                    body="Review the assigned incident in the crew dashboard.",
                    delivery_status="DELIVERED",
                )
            )
    r.incident = s.id
    s.emergency_qr_token = None
    db.commit()
    if not s.assigned_ambulance_id:
        schedule_sos_escalation_check(s.id)
    await _broadcast_sos_update(db, s, guest, "emergency.created")
    return snapshot(db, r)


@router.post("/track")
@limiter.limit("30/minute")
def track(request: Request, p: Receipt, db: DB):
    return snapshot(db, db.get(Ride, lookup(p.receipt)))


@router.post("/beds/{incident}")
def bed(incident: str, u: Actor, db: DB):
    s = db.get(EmergencyRequest, incident, with_for_update=True)
    if not (s and u.role == UserRole.HOSPITAL_ADMIN and u.linked_hospital_id == s.assigned_hospital_id):
        raise HTTPException(403, "Access denied")
    r = db.query(Ride).filter_by(incident=incident).first()
    if not (r and s.status not in ("CANCELLED", "PATIENT_ARRIVED")):
        raise HTTPException(409, "Not an active Lifeline request")
    b = (
        db.query(HospitalBed)
        .filter_by(hospital_id=s.assigned_hospital_id, category="Emergency")
        .with_for_update()
        .first()
    )
    check(
        b
        and b.available_beds
        > db.query(Ride)
        .filter(Ride.bed_site == s.assigned_hospital_id, Ride.bed > now(), Ride.id != r.id)
        .count(),
        "No free emergency bed",
        409,
    )
    r.bed = now() + timedelta(minutes=10)
    r.bed_site = s.assigned_hospital_id
    r.handover_code = "ER-HOLD-" + secrets.token_hex(2).upper()
    audit(db, u, "BED_HELD", incident)
    db.commit()
    return {"expires": r.bed, "handoverCode": r.handover_code}


class Card(Body):
    token: str = Field(min_length=20, max_length=120)


@router.post("/card")
def resolve_card(p: Card, u: Actor, db: DB):
    check(u.role in (UserRole.HOSPITAL_ADMIN, UserRole.AMBULANCE_STAFF, UserRole.DOCTOR))
    patient = (
        db.query(Patient).filter_by(qr_access_token=p.token, qr_consent_granted=True, deleted_at=None).first()
    )
    if not (patient and patient.qr_access_token and secrets.compare_digest(patient.qr_access_token, p.token)):
        raise HTTPException(403, "Card invalid or revoked")
    audit(db, u, "READ_CARD", patient.id)
    db.commit()
    return dict(
        blood=patient.blood_group if patient.qr_include_blood else None,
        patientSelectedMedicines=[
            m.name
            for m in db.query(Medicine)
            .filter_by(patient_id=patient.id, status="Active", deleted_at=None)
            .filter(Medicine.id.in_(patient.qr_medicine_ids or []))
            .all()
        ],
        allergies=patient.allergies if patient.qr_include_allergies else None,
        instructions=patient.emergency_instructions if patient.qr_include_instructions else None,
        contact=patient.emergency_contact_phone if patient.qr_include_emergency_contact else None,
    )


@router.post("/receipt")
@limiter.limit("10/minute")
def new_receipt(request: Request):
    return {"receipt": secrets.token_urlsafe(32)}


@router.get("/ops/health")
def ops_health(db: DB):
    """Minimal redacted readiness probe — zero IDs, names, secrets, or PHI."""
    metrics = collect_lifeline_metrics(db, settings=get_settings())
    return {
        "status": "degraded" if metrics["workerStale"] else "ok",
        "workerStale": metrics["workerStale"],
        "pushMode": metrics["pushMode"],
        "bridgeMode": metrics["bridgeMode"],
    }


@router.get("/ops/metrics")
def ops_metrics(
    _u: Annotated[AuthPrincipal, Depends(require_roles(UserRole.HOSPITAL_ADMIN))],
    db: DB,
):
    """Aggregate operational metrics for authorized hospital admins — zero IDs or PHI."""
    return collect_lifeline_metrics(db, settings=get_settings())
