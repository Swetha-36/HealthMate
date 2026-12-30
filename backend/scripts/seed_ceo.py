"""Run from integrated backend as python -m scripts.seed_ceo. Synthetic data only."""
import os
import secrets
from pathlib import Path

from sqlalchemy import text

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import SessionLocal, engine
from app.db.spatial import to_wkt_point
from app.models.domain import (
    Doctor,
    DoctorAvailability,
    DoctorHospitalAssignment,
    Hospital,
    HospitalBed,
    Patient,
    User,
)

SITES = [
    ("Lotus", "Benz Circle", 16.499, 80.653),
    ("River", "Labbipet", 16.501, 80.640),
    ("Orchid", "Patamata", 16.493, 80.665),
    ("Meadow", "Gandhi Nagar", 16.517, 80.627),
    ("Sunrise", "Gunadala", 16.525, 80.663),
]
SPECIALTIES = ["Cardiologist", "Dermatologist", "Orthopedic Surgeon", "Pediatrician", "Neurologist"]


def main():
    target = os.environ.get("CEO_DEMO_HOST")
    if (get_settings().environment != "development" or engine.dialect.name != "postgresql"
            or not target or engine.url.host != target):
        raise SystemExit("Use a separate development PostgreSQL database and confirm CEO_DEMO_HOST.")
    if input(f"Verify isolated project {target}, database {engine.url.database}. Type SEED DEMO: ") != "SEED DEMO":
        raise SystemExit("Cancelled")
    credentials = []
    with SessionLocal.begin() as db:
        db.execute(text("select pg_advisory_xact_lock(58375401)"))
        if db.execute(text("select version_num from alembic_version")).scalar_one() != "0002_patient_family_auth_concurrency":
            raise SystemExit("Review migration revision before seeding")
        for model in (User, Hospital, Patient, Doctor, DoctorHospitalAssignment, DoctorAvailability, HospitalBed):
            if db.query(model).first() is not None:
                raise SystemExit("Existing data found. No changes. Use a fresh sandbox.")

        def account(code, role, name, **links):
            email = f"{code}@demo.example"
            password = secrets.token_urlsafe(20)
            identifier = "usr_" + code
            db.add(User(id=identifier, email=email, full_name=name, role=role,
                        password_hash=hash_password(password), **links))
            db.flush()
            credentials.append(f"{role}\t{email}\t{password}")
            return identifier

        for i, (name, area, lat, lon) in enumerate(SITES, 1):
            hid = f"demo_h{i}"
            admin = account(f"admin{i}", "HOSPITAL_ADMIN", f"Demo Admin {i}", linked_hospital_id=hid)
            db.add(Hospital(id=hid, name=f"Demo {name} Hospital", admin_user_id=admin,
                            address=f"Demo site {i}, {area}", city="Vijayawada", area=area,
                            latitude=lat, longitude=lon, location=to_wkt_point(lat, lon),
                            phone="Unavailable", verified_badge=False, emergency_available=False,
                            description="Fictional training site. No clinical services."))
            db.flush()
            for category, total in (("General", 30), ("ICU", 6), ("Emergency", 5)):
                db.add(HospitalBed(id=f"{hid}_{category}", hospital_id=hid, category=category,
                                   total_beds=total, occupied_beds=total-i, available_beds=i))
            for n, specialty in enumerate(("General Physician", SPECIALTIES[i-1]), 2*i-1):
                did = f"demo_d{n}"
                title = f"Dr Demo {n:02}"
                uid = account(f"doctor{n}", "DOCTOR", title, linked_doctor_id=did, linked_hospital_id=hid)
                db.add(Doctor(id=did, user_id=uid, full_name=title, specialization=specialty,
                              currency="INR", in_person_fee=400+50*n, video_fee=300+50*n,
                              languages=["Telugu", "English"], rating=0, review_count=0))
                db.flush()
                db.add(DoctorHospitalAssignment(id="link_"+did, doctor_id=did, hospital_id=hid,
                                               working_days=[1,2,3,4,5], consultation_timings="09:00–17:00 IST"))
                db.add(DoctorAvailability(id="hours_"+did, doctor_id=did, hospital_id=hid,
                                          consultation_types=["In-Person"], slot_template=["09:00","10:30","14:00","16:00"],
                                          video_slot_template=[]))
        for i in range(1, 7):
            pid = f"demo_p{i}"
            title = f"Demo Patient {i}"
            uid = account(f"patient{i}", "PATIENT", title, linked_patient_id=pid)
            db.add(Patient(id=pid, user_id=uid, full_name=title, email=f"patient{i}@demo.example",
                           qr_consent_granted=False, qr_include_allergies=False,
                           qr_include_emergency_contact=False, qr_include_instructions=False))
        db.flush()
        path = Path.home() / (".healthmate-ceo-credentials.tsv" if target == "127.0.0.1" else ".healthmate-cloud-credentials.tsv")
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as output:
            output.write("\n".join(credentials)+"\n")
    print("Demo committed. Credentials saved privately to", path)


if __name__ == "__main__":
    main()
