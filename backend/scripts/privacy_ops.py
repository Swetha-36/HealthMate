"""Local, audited privacy operations. Never pass secrets via CLI arguments."""

import argparse
import base64
import getpass
import time
from datetime import timedelta
from uuid import UUID

from cryptography.hazmat.primitives.hashes import SHA1
from cryptography.hazmat.primitives.twofactor.totp import TOTP

from app.core.config import get_settings
from app.core.security import encrypt_sensitive_json
from app.db.session import SessionLocal
from app.models.domain import User
from app.models.privacy import Case, LoginSession, StaffFactor, utcnow
from app.services.privacy import record


def enroll(db, subject: str, ticket: UUID):
    user = db.get(User, subject, with_for_update=True)
    if not user or user.role == "PATIENT" or not user.active or user.deleted_at:
        raise SystemExit("Active staff account required")
    if db.query(StaffFactor).filter_by(subject=subject).first():
        raise SystemExit("Existing enrollment requires a separate recovery review")
    raw = getpass.getpass("Provisioned Base32 authenticator secret (hidden) ").strip().upper()
    key = base64.b32decode(raw + "=" * (-len(raw) % 8))
    if len(key) < 20:
        raise SystemExit("At least 160 bits required")
    code = getpass.getpass("Current authenticator code (hidden) ").strip()
    now = int(time.time())
    TOTP(key, 6, SHA1(), 30).verify(code.encode(), now)
    db.add(
        StaffFactor(
            subject=subject, encrypted=encrypt_sensitive_json({"key": key.hex()}), last_counter=now // 30
        )
    )
    db.query(LoginSession).filter_by(subject=subject).update({LoginSession.revoked: True})
    record(db, subject, "provisioning", "ENROLLED", "staff_mfa", evidence={"ticket": str(ticket)})
    db.commit()


def expire(db, apply: bool):
    # Only closed administrative ticket contents. Do not alter medical records,
    # nominations, guardian evidence, disclosure history or held subjects.
    held = db.query(Case.subject).filter(Case.hold.is_(True))
    q = db.query(Case).filter(
        Case.closed < utcnow() - timedelta(days=366),
        Case.kind.in_(["access", "export", "correction", "withdrawal"]),
        Case.subject.notin_(held),
        Case.details.is_not(None),
    )
    print("Eligible administrative tickets", q.count())
    if apply:
        for case in q.with_for_update().limit(250):
            case.details = None
            case.response = None
            record(db, case.subject, "retention", "PURGED", "ticket_content", evidence={"case": case.id})
        db.commit()


def main():
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(required=True, dest="operation")
    factor = sub.add_parser("enroll")
    factor.add_argument("account")
    factor.add_argument("ticket", type=UUID)
    audit = sub.add_parser("retention")
    audit.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    get_settings().assert_production_ready()
    with SessionLocal() as db:
        if args.operation == "enroll":
            enroll(db, args.account, args.ticket)
        else:
            expire(db, args.apply)


if __name__ == "__main__":
    main()
