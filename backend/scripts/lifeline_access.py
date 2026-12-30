"""Operator-only setup. Grant a verified user's site scope explicitly, never via public registration."""

import argparse

from app.db.session import SessionLocal
from app.models.domain import User
from app.models.lifeline import Access
from app.models.pharmacy import PharmacyPartner
from app.services.lifeline import banks


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--user", required=True)
    group = cli.add_mutually_exclusive_group(required=True)
    group.add_argument("--bank")
    group.add_argument("--pharmacy")
    group.add_argument("--revoke", action="store_true")
    cli.add_argument("--lat", type=float)
    cli.add_argument("--lon", type=float)
    args = cli.parse_args()
    with SessionLocal.begin() as db:
        u = db.get(User, args.user)
        row = db.get(Access, args.user)
        if args.revoke:
            if row:
                db.delete(row)
            return
        if not u or u.deleted_at or not u.active:
            cli.error("Active staff account required.")
        if not row:
            row = Access(user_id=u.id)
        if args.bank:
            if (
                u.role != "HOSPITAL_ADMIN"
                or u.linked_hospital_id != args.bank
                or args.bank not in {b.id for b in banks(db)}
            ):
                cli.error("Use the assigned administrator of a verified bank.")
            row.bank = args.bank
        if args.pharmacy:
            shop = db.get(PharmacyPartner, args.pharmacy)
            if not shop or not shop.is_active:
                cli.error("Active partner required.")
            if (
                args.lat is None
                or args.lon is None
                or not -90 <= args.lat <= 90
                or not -180 <= args.lon <= 180
            ):
                cli.error("Verified site coordinates required.")
            row.pharmacy = shop.id
            row.lat = args.lat
            row.lon = args.lon
        db.add(row)


if __name__ == "__main__":
    main()
