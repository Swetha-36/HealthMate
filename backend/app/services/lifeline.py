"""Authoritative invitation, expiry, and reservation rules shared by API and worker."""

from datetime import timedelta, timezone

from sqlalchemy import func

from app.db.spatial import haversine_km, is_postgres, st_dwithin_km_expr
from app.models.domain import Hospital, HospitalFacility
from app.models.lifeline import BankOffer, Case, Donor, Hold, Invite, now


def utc(t):
    return t.replace(tzinfo=timezone.utc) if t and not t.tzinfo else t


def banks(db):
    return (
        db.query(Hospital)
        .join(HospitalFacility)
        .filter(
            Hospital.deleted_at.is_(None),
            Hospital.verified_badge.is_(True),
            HospitalFacility.available.is_(True),
            func.lower(HospitalFacility.facility_code) == "blood_bank",
        )
        .all()
    )


def active(d, t):
    return (
        d and d.active and utc(d.refreshed) > t - timedelta(hours=24) and (not d.until or utc(d.until) <= t)
    )


def close(db, c, state):
    c.state = state
    db.query(Invite).filter(
        Invite.case_id == c.id, Invite.state.in_(["OFFERED", "ACCEPTED", "CHECKED_IN"])
    ).update(
        {
            "state": "CLOSED",
            "token": None,
            "delivery_state": "EXPIRED" if state == "EXPIRED" else "CANCELLED",
            "lease_owner": None,
            "lease_expires_at": None,
        }
    )
    db.query(BankOffer).filter_by(case_id=c.id).update({"units": 0})


def expand(db, c, sites, t):
    if c.state != "VERIFIED":
        return
    if utc(c.expires) <= t or c.bank not in sites:
        close(db, c, "EXPIRED")
        return
    site = sites[c.bank]
    elapsed = (t - utc(c.verified)).total_seconds()
    band = min(20, 5 + 5 * int(max(0, elapsed) // 300))
    q = db.query(Donor).filter(
        Donor.active.is_(True),
        Donor.group == c.group,
        Donor.user_id != c.owner,
        Donor.refreshed > t - timedelta(hours=24),
    )
    if is_postgres(db):
        q = q.filter(st_dwithin_km_expr(Donor.location, site.latitude, site.longitude, 20))
    matches = [
        (d.user_id, haversine_km(d.lat, d.lon, site.latitude, site.longitude)) for d in q if active(d, t)
    ]
    if sum(dist <= 5 for _, dist in matches) < 3:
        band = max(10, band)
    c.ring = max(c.ring, band)
    existing = {i for (i,) in db.query(Invite.donor).filter_by(case_id=c.id)}
    offers = db.query(BankOffer).filter_by(case_id=c.id).all()
    reserved = sum(o.units for o in offers if o.expires and utc(o.expires) > t)
    if reserved + c.filled >= c.units:
        return
    for uid, dist in matches:
        if dist <= c.ring and uid not in existing:
            db.add(Invite(case_id=c.id, donor=uid, distance=dist))
    km = (
        (5 if elapsed < 300 else 10 if elapsed < 600 else None)
        if c.critical
        else (0 if elapsed < 600 else 15 if elapsed < 900 else None)
    )
    known = {o.bank for o in offers}
    for bank in sites.values():
        if bank.id in known or bank.id == c.bank:
            continue
        if (km is None and bank.city == site.city) or (
            km and haversine_km(site.latitude, site.longitude, bank.latitude, bank.longitude) <= km
        ):
            db.add(BankOffer(case_id=c.id, bank=bank.id))


def tick(db, clock=now):
    t = utc(clock())
    sites = {b.id: b for b in banks(db)}
    for c in db.query(Case).filter_by(state="VERIFIED").with_for_update(skip_locked=True):
        expand(db, c, sites, t)
    db.query(Hold).filter(Hold.state == "HELD", Hold.expires <= t).update(
        {"state": "EXPIRED"}, synchronize_session=False
    )
    db.commit()
