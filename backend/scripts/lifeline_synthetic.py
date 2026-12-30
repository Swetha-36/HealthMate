"""Disposable synthetic Lifeline fixture setup and cleanup CLI.

STRICT SAFETY GUARDS:
- Requires LIFELINE_DISPOSABLE_ENV=1
- Requires --confirm-disposable flag
- Refuses ENVIRONMENT=production
- Refuses the shared local database port 55489 unconditionally
- Never prints plaintext passwords, tokens, or personal contact data
"""

import argparse
import json
import os
import secrets
import sys
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.domain import (
    Ambulance,
    AmbulanceAssignment,
    EmergencyNotification,
    EmergencyRequest,
    FamilyAccessPermission,
    Hospital,
    HospitalBed,
    HospitalFacility,
    Patient,
    User,
)
from app.models.lifeline import Access, BankOffer, BridgeRequest, Case, Donor, Hold, Invite, Lot, Ride
from app.models.pharmacy import PharmacyPartner

PREFIX = "syn_ll_"
SYN_EMAIL_DOMAIN = "lifeline-synthetic.invalid"
FORBIDDEN_PORTS = (":55489/", ":55489?", ":55489")


def assert_disposable_target(*, confirm_disposable: bool, db_url: str | None = None, env_name: str | None = None) -> None:
    cfg = get_settings()
    target_env = (env_name if env_name is not None else cfg.environment).strip().lower()
    target_url = db_url if db_url is not None else str(cfg.database_url)
    flag = str(os.getenv("LIFELINE_DISPOSABLE_ENV", cfg.lifeline_disposable_env)).strip()

    if not confirm_disposable:
        raise RuntimeError("Refusing to run without --confirm-disposable.")
    if flag != "1":
        raise RuntimeError("Refusing to run unless LIFELINE_DISPOSABLE_ENV=1.")
    if target_env == "production":
        raise RuntimeError("Refusing to seed or clean synthetic data in production.")
    if any(marker in target_url for marker in FORBIDDEN_PORTS):
        raise RuntimeError("Refusing to touch shared local database port 55489.")


def setup_synthetic_fixture(db: Session, *, password: str | None = None) -> dict[str, str | int]:
    """Create isolated fictional actors, hospitals, fleet, pharmacies, lots, and family links."""
    raw_password = password or os.getenv("LIFELINE_SYNTHETIC_PASSWORD") or secrets.token_urlsafe(18)
    pw_hash = hash_password(raw_password)
    now_dt = datetime.now(timezone.utc)
    future_date = (now_dt + timedelta(days=365)).date().isoformat()

    def _upsert(model, pk: str, **kwargs):
        obj = db.get(model, pk)
        if obj is None:
            obj = model(id=pk, **kwargs)
            db.add(obj)
        return obj

    # Hospitals (Bank A & Bank B)
    _upsert(
        Hospital,
        f"{PREFIX}bank_a",
        name="Synthetic Bank Alpha",
        city="TestCity",
        latitude=17.4000,
        longitude=78.4000,
        address="1 Synthetic Rd",
        phone="000-000-0101",
        verified_badge=True,
    )
    _upsert(
        Hospital,
        f"{PREFIX}bank_b",
        name="Synthetic Bank Beta",
        city="TestCity",
        latitude=17.4500,
        longitude=78.4500,
        address="2 Synthetic Rd",
        phone="000-000-0102",
        verified_badge=True,
    )
    _upsert(
        HospitalFacility,
        f"{PREFIX}fac_a",
        hospital_id=f"{PREFIX}bank_a",
        facility_code="blood_bank",
        label="Blood bank",
        available=True,
    )
    _upsert(
        HospitalFacility,
        f"{PREFIX}fac_b",
        hospital_id=f"{PREFIX}bank_b",
        facility_code="blood_bank",
        label="Blood bank",
        available=True,
    )
    _upsert(
        HospitalBed,
        f"{PREFIX}bed_a_er",
        hospital_id=f"{PREFIX}bank_a",
        category="Emergency",
        total_beds=10,
        occupied_beds=4,
        available_beds=6,
    )

    # Pharmacies (A & B)
    _upsert(
        PharmacyPartner,
        f"{PREFIX}rx_a",
        name="Synthetic Rx Alpha",
        license_number="SYN-RX-001",
        area="Central",
        city="TestCity",
        phone="000-000-0201",
        is_24x7=True,
        is_active=True,
    )
    _upsert(
        PharmacyPartner,
        f"{PREFIX}rx_b",
        name="Synthetic Rx Beta",
        license_number="SYN-RX-002",
        area="North",
        city="TestCity",
        phone="000-000-0202",
        is_24x7=False,
        is_active=True,
    )

    # Users
    user_specs = [
        ("requester", "PATIENT", f"{PREFIX}pat_req", None, None, None),
        ("donor_near", "PATIENT", f"{PREFIX}pat_near", None, None, None),
        ("donor_far", "PATIENT", f"{PREFIX}pat_far", None, None, None),
        ("unrelated", "PATIENT", f"{PREFIX}pat_other", None, None, None),
        ("desk_a", "HOSPITAL_ADMIN", None, None, f"{PREFIX}bank_a", None),
        ("desk_b", "HOSPITAL_ADMIN", None, None, f"{PREFIX}bank_b", None),
        ("doctor", "DOCTOR", None, f"{PREFIX}doc_a", f"{PREFIX}bank_a", None),
        ("crew_a", "AMBULANCE_STAFF", None, None, f"{PREFIX}bank_a", f"{PREFIX}amb_bls"),
        ("rx_staff_a", "HOSPITAL_ADMIN", None, None, f"{PREFIX}bank_a", None),
        ("rx_staff_b", "HOSPITAL_ADMIN", None, None, f"{PREFIX}bank_b", None),
    ]
    for slug, role, pat_id, doc_id, hosp_id, amb_id in user_specs:
        _upsert(
            User,
            f"{PREFIX}u_{slug}",
            email=f"{slug}@{SYN_EMAIL_DOMAIN}",
            password_hash=pw_hash,
            role=role,
            full_name=f"Synthetic {slug.replace('_', ' ').title()}",
            linked_patient_id=pat_id,
            linked_doctor_id=doc_id,
            linked_hospital_id=hosp_id,
            linked_ambulance_id=amb_id,
            active=True,
        )
    # Flush parent rows before child inserts so FK constraints pass on PostgreSQL & SQLite FK mode.
    db.flush()

    # Patients (self + permitted family member + revoked family member)
    _upsert(
        Patient,
        f"{PREFIX}pat_req",
        user_id=f"{PREFIX}u_requester",
        full_name="Synthetic Requester",
        blood_group="A+",
        allergies="Synthetic allergy note",
        emergency_instructions="Synthetic instruction",
        emergency_contact_phone="000-000-0999",
        qr_access_token=f"{PREFIX}qr_token_" + "x" * 24,
        qr_consent_granted=True,
    )
    _upsert(
        Patient,
        f"{PREFIX}pat_near",
        user_id=f"{PREFIX}u_donor_near",
        full_name="Synthetic Donor Near",
        blood_group="A+",
    )
    _upsert(
        Patient,
        f"{PREFIX}pat_far",
        user_id=f"{PREFIX}u_donor_far",
        full_name="Synthetic Donor Far",
        blood_group="A+",
    )
    _upsert(
        Patient,
        f"{PREFIX}pat_other",
        user_id=f"{PREFIX}u_unrelated",
        full_name="Synthetic Unrelated",
        blood_group="O+",
    )
    _upsert(
        Patient,
        f"{PREFIX}pat_fam_ok",
        full_name="Synthetic Permitted Member",
        blood_group="A+",
    )
    _upsert(
        Patient,
        f"{PREFIX}pat_fam_rev",
        full_name="Synthetic Revoked Member",
        blood_group="B+",
    )
    db.flush()

    _upsert(
        FamilyAccessPermission,
        f"{PREFIX}fam_ok",
        family_group_id=f"{PREFIX}fg_1",
        patient_id=f"{PREFIX}pat_fam_ok",
        caregiver_user_id=f"{PREFIX}u_requester",
        member_name="Synthetic Permitted Member",
        relationship="Parent",
        invitation_status="Active",
        can_view_records=True,
        can_manage_appointments=True,
    )
    _upsert(
        FamilyAccessPermission,
        f"{PREFIX}fam_rev",
        family_group_id=f"{PREFIX}fg_1",
        patient_id=f"{PREFIX}pat_fam_rev",
        caregiver_user_id=f"{PREFIX}u_requester",
        member_name="Synthetic Revoked Member",
        relationship="Sibling",
        invitation_status="Revoked",
        can_view_records=False,
        can_manage_appointments=False,
    )

    # Ambulances (1 matching staffed, 1 unavailable)
    _upsert(
        Ambulance,
        f"{PREFIX}amb_bls",
        staff_user_id=f"{PREFIX}u_crew_a",
        hospital_id=f"{PREFIX}bank_a",
        vehicle_number="SYN-BLS-01",
        driver_name="Synthetic Crew One",
        driver_phone="000-000-0301",
        category="Basic Life Support",
        availability_status="Available",
        current_latitude=17.4010,
        current_longitude=78.4010,
    )
    _upsert(
        Ambulance,
        f"{PREFIX}amb_busy",
        staff_user_id=None,
        hospital_id=f"{PREFIX}bank_a",
        vehicle_number="SYN-ALS-99",
        driver_name="Synthetic Busy Unit",
        driver_phone="000-000-0302",
        category="Advanced Life Support",
        availability_status="On Trip",
    )

    # Lifeline staff scopes
    for uid, bank_id, rx_id, lat, lon in [
        (f"{PREFIX}u_desk_a", f"{PREFIX}bank_a", None, None, None),
        (f"{PREFIX}u_desk_b", f"{PREFIX}bank_b", None, None, None),
        (f"{PREFIX}u_rx_staff_a", None, f"{PREFIX}rx_a", 17.402, 78.402),
        (f"{PREFIX}u_rx_staff_b", None, f"{PREFIX}rx_b", 17.452, 78.452),
    ]:
        if db.get(Access, uid) is None:
            db.add(Access(user_id=uid, bank=bank_id, pharmacy=rx_id, lat=lat, lon=lon))

    # Donors (near ~0.5km, far ~16km)
    if db.get(Donor, f"{PREFIX}u_donor_near") is None:
        db.add(
            Donor(
                user_id=f"{PREFIX}u_donor_near",
                group="A+",
                lat=17.404,
                lon=78.404,
                active=True,
                refreshed=now_dt,
            )
        )
    if db.get(Donor, f"{PREFIX}u_donor_far") is None:
        db.add(
            Donor(
                user_id=f"{PREFIX}u_donor_far",
                group="A+",
                lat=17.545,
                lon=78.400,
                active=True,
                refreshed=now_dt,
            )
        )

    # Pharmacy lots
    _upsert(
        Lot,
        f"{PREFIX}lot_a1",
        pharmacy=f"{PREFIX}rx_a",
        name="Synthetic Anti-Venom",
        salt="Polyvalent",
        strength="10ml",
        batch="SYN-B1",
        expiry=future_date,
        count=4,
        observed=now_dt,
        blocked=False,
    )
    _upsert(
        Lot,
        f"{PREFIX}lot_b1",
        pharmacy=f"{PREFIX}rx_b",
        name="Synthetic Insulin",
        salt="Regular",
        strength="100IU",
        batch="SYN-B2",
        expiry=future_date,
        count=2,
        observed=now_dt,
        blocked=False,
    )

    db.commit()
    return {
        "prefix": PREFIX,
        "hospitals": 2,
        "pharmacies": 2,
        "users": len(user_specs),
        "donors": 2,
        "lots": 2,
    }


def cleanup_synthetic_fixture(db: Session) -> dict[str, int]:
    """Delete ONLY records belonging to the synthetic Lifeline prefix."""
    removed: dict[str, int] = {}

    case_ids = [r[0] for r in db.query(Case.id).filter(Case.bank.like(f"{PREFIX}%")).all()]
    lot_ids = [r[0] for r in db.query(Lot.id).filter(Lot.pharmacy.like(f"{PREFIX}%")).all()]
    incident_ids = [
        r[0]
        for r in db.query(EmergencyRequest.id)
        .filter(EmergencyRequest.assigned_hospital_id.like(f"{PREFIX}%"))
        .all()
    ]

    removed["bridge_requests"] = db.query(BridgeRequest).filter(
        BridgeRequest.record_id.in_(case_ids + incident_ids + [f"{PREFIX}dummy"])
    ).delete(synchronize_session=False)
    if case_ids:
        removed["invites"] = db.query(Invite).filter(Invite.case_id.in_(case_ids)).delete(synchronize_session=False)
        removed["bank_offers"] = db.query(BankOffer).filter(BankOffer.case_id.in_(case_ids)).delete(synchronize_session=False)
        removed["cases"] = db.query(Case).filter(Case.id.in_(case_ids)).delete(synchronize_session=False)
    if lot_ids:
        removed["holds"] = db.query(Hold).filter(Hold.lot.in_(lot_ids)).delete(synchronize_session=False)
        removed["lots"] = db.query(Lot).filter(Lot.id.in_(lot_ids)).delete(synchronize_session=False)
    if incident_ids:
        removed["rides"] = db.query(Ride).filter(Ride.incident.in_(incident_ids)).delete(synchronize_session=False)
        removed["assignments"] = db.query(AmbulanceAssignment).filter(
            AmbulanceAssignment.emergency_request_id.in_(incident_ids)
        ).delete(synchronize_session=False)
        removed["emergency_notifications"] = db.query(EmergencyNotification).filter(
            EmergencyNotification.emergency_request_id.in_(incident_ids)
        ).delete(synchronize_session=False)
        removed["emergency_requests"] = db.query(EmergencyRequest).filter(
            EmergencyRequest.id.in_(incident_ids)
        ).delete(synchronize_session=False)

    removed["donors"] = db.query(Donor).filter(Donor.user_id.like(f"{PREFIX}%")).delete(synchronize_session=False)
    removed["access"] = db.query(Access).filter(Access.user_id.like(f"{PREFIX}%")).delete(synchronize_session=False)
    removed["family_permissions"] = db.query(FamilyAccessPermission).filter(
        FamilyAccessPermission.id.like(f"{PREFIX}%")
    ).delete(synchronize_session=False)
    db.flush()
    removed["ambulances"] = db.query(Ambulance).filter(Ambulance.id.like(f"{PREFIX}%")).delete(synchronize_session=False)
    removed["patients"] = db.query(Patient).filter(Patient.id.like(f"{PREFIX}%")).delete(synchronize_session=False)
    removed["hospital_beds"] = db.query(HospitalBed).filter(HospitalBed.id.like(f"{PREFIX}%")).delete(synchronize_session=False)
    removed["hospital_facilities"] = db.query(HospitalFacility).filter(
        HospitalFacility.id.like(f"{PREFIX}%")
    ).delete(synchronize_session=False)
    removed["pharmacies"] = db.query(PharmacyPartner).filter(PharmacyPartner.id.like(f"{PREFIX}%")).delete(synchronize_session=False)
    removed["hospitals"] = db.query(Hospital).filter(Hospital.id.like(f"{PREFIX}%")).delete(synchronize_session=False)
    db.flush()
    removed["users"] = db.query(User).filter(User.id.like(f"{PREFIX}%")).delete(synchronize_session=False)
    db.commit()
    return removed


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--setup", action="store_true")
    group.add_argument("--cleanup", action="store_true")
    parser.add_argument("--confirm-disposable", action="store_true")
    args = parser.parse_args()

    assert_disposable_target(confirm_disposable=args.confirm_disposable)
    with SessionLocal() as db:
        out = setup_synthetic_fixture(db) if args.setup else cleanup_synthetic_fixture(db)
    print(json.dumps(out, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    sys.exit(main())
