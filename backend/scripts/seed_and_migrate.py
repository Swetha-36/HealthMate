"""Idempotent seed & SQLite-to-PostgreSQL migration script.

Preserves existing patient, doctor, hospital, ambulance, and emergency records from
the legacy Node SQLite database (../backend/db/healthmate.sqlite) if present without
duplicating records, and seeds baseline development records in non-production.
"""
import argparse
import json
import os
import sqlite3
from pathlib import Path
from typing import Optional

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.db.spatial import to_wkt_point
from app.models.domain import (
    Ambulance,
    Doctor,
    DoctorAvailability,
    DoctorHospitalAssignment,
    Hospital,
    HospitalBed,
    HospitalEquipment,
    HospitalFacility,
    Patient,
    User,
)

DEFAULT_LEGACY_SQLITE_PATH = Path(
    os.getenv("LEGACY_SQLITE_PATH", str(Path(__file__).resolve().parents[1] / "legacy_healthmate.sqlite"))
)


def seed_baseline_catalog(db: Session) -> dict[str, int]:
    settings = get_settings()
    inserted = {"hospitals": 0, "doctors": 0, "ambulances": 0, "users": 0, "patients": 0}

    hospitals_data = [
        {
            "id": "hosp_st_jude",
            "name": "St. Jude Regional Medical Center",
            "address": "450 Medical Plaza Drive, Downtown",
            "city": "Springfield",
            "area": "Downtown",
            "pin_code": "62701",
            "latitude": 39.7995,
            "longitude": -89.6448,
            "phone": "+1 (555) 401-2200",
            "email": "er@stjude.mediconnect.local",
            "description": "Level-1 Trauma, 24/7 Cardiac ICU, emergency ambulance dispatch, and multi-specialty inpatient care.",
            "operating_hours": "Open 24 Hours",
            "is_open": True,
            "emergency_available": True,
            "facilities": [
                ("emergency", "Emergency Department", True),
                ("icu", "ICU", True),
                ("wards", "General Wards", True),
                ("ot", "Operation Theatres", True),
                ("pharmacy", "Pharmacy", True),
                ("lab", "Laboratory", True),
                ("radiology", "Radiology", True),
                ("ambulance", "Ambulance Services", True),
                ("blood_bank", "Blood Bank", True),
            ],
            "beds": [("ICU", 24, 15), ("General", 120, 78), ("Emergency", 18, 9)],
            "equipment": [
                ("ICU Ventilator Series-X", "Life Support", 18, 11, "Operational"),
                ("CT Scanner 128-Slice", "Radiology", 2, 2, "Operational"),
                ("Defibrillator Monitor", "Emergency", 14, 12, "Operational"),
            ],
        },
        {
            "id": "hosp_vitalis",
            "name": "Vitalis Multi-Specialty Hospital",
            "address": "1045 Eastgate Parkway, Eastgate",
            "city": "Springfield",
            "area": "Eastgate",
            "pin_code": "62703",
            "latitude": 39.8140,
            "longitude": -89.6120,
            "phone": "+1 (555) 488-1900",
            "email": "dispatch@vitalis.mediconnect.local",
            "description": "Regional trauma, orthopedic, pulmonary, and emergency surgical hospital with blood bank.",
            "operating_hours": "Open 24 Hours",
            "is_open": True,
            "emergency_available": True,
            "facilities": [
                ("emergency", "Emergency Department", True),
                ("icu", "ICU", True),
                ("wards", "General Wards", True),
                ("ot", "Operation Theatres", True),
                ("pharmacy", "Pharmacy", True),
                ("lab", "Laboratory", True),
                ("radiology", "Radiology", True),
                ("ambulance", "Ambulance Services", True),
                ("blood_bank", "Blood Bank", True),
            ],
            "beds": [("ICU", 20, 12), ("General", 96, 62), ("Emergency", 16, 7)],
            "equipment": [
                ("Trauma Ventilator", "Life Support", 12, 9, "Operational"),
                ("Mobile X-Ray Unit", "Radiology", 4, 3, "Operational"),
            ],
        },
        {
            "id": "hosp_meadowbrook",
            "name": "Meadowbrook Skin & Wellness Clinic",
            "address": "37 Maple Terrace, Northpark",
            "city": "Springfield",
            "area": "Northpark",
            "pin_code": "62707",
            "latitude": 39.8260,
            "longitude": -89.6490,
            "phone": "+1 (555) 477-3020",
            "email": "hello@meadowbrook.mediconnect.local",
            "description": "Dermatology, pediatrics, and outpatient wellness clinic.",
            "operating_hours": "09:00 AM - 07:00 PM",
            "is_open": True,
            "emergency_available": False,
            "facilities": [
                ("pharmacy", "Pharmacy", True),
                ("lab", "Laboratory", True),
            ],
            "beds": [("ICU", 0, 0), ("General", 12, 6), ("Emergency", 0, 0)],
            "equipment": [("UVB Phototherapy Booth", "Dermatology", 2, 2, "Operational")],
        },
    ]

    for h in hospitals_data:
        if not db.get(Hospital, h["id"]):
            db.add(
                Hospital(
                    id=h["id"],
                    name=h["name"],
                    address=h["address"],
                    city=h["city"],
                    area=h["area"],
                    pin_code=h["pin_code"],
                    latitude=h["latitude"],
                    longitude=h["longitude"],
                    location=to_wkt_point(h["latitude"], h["longitude"]),
                    phone=h["phone"],
                    email=h["email"],
                    description=h["description"],
                    operating_hours=h["operating_hours"],
                    is_open=h["is_open"],
                    emergency_available=h["emergency_available"],
                    verified_badge=True,
                )
            )
            for idx, (code, label, avail) in enumerate(h["facilities"]):
                db.add(
                    HospitalFacility(
                        id=f"fac_{h['id']}_{code}",
                        hospital_id=h["id"],
                        facility_code=code,
                        label=label,
                        available=avail,
                    )
                )
            for cat, total, occupied in h["beds"]:
                db.add(
                    HospitalBed(
                        id=f"bed_{h['id']}_{cat.lower()}",
                        hospital_id=h["id"],
                        category=cat,
                        total_beds=total,
                        occupied_beds=occupied,
                        available_beds=max(0, total - occupied),
                    )
                )
            for idx, (name, cat, tq, aq, st) in enumerate(h["equipment"]):
                db.add(
                    HospitalEquipment(
                        id=f"eq_{h['id']}_{idx + 1}",
                        hospital_id=h["id"],
                        name=name,
                        category=cat,
                        total_quantity=tq,
                        available_quantity=aq,
                        status=st,
                    )
                )
            inserted["hospitals"] += 1

    db.flush()

    doctors_data = [
        ("doc_helena_carter", "Dr. Helena Carter", "Cardiologist", "MD, FACC", 14, 4.9, 286, 120, 95, "hosp_st_jude", True, "09:00 AM - 05:00 PM"),
        ("doc_david_chen", "Dr. David Chen", "Cardiologist", "MD, PhD Cardiac Electrophysiology", 11, 4.8, 194, 110, 85, "hosp_vitalis", False, "10:00 AM - 06:00 PM"),
        ("doc_amara_vance", "Dr. Amara Brooks", "General Physician", "MBBS, MD Internal Medicine", 9, 4.9, 412, 65, 50, "hosp_st_jude", True, "08:30 AM - 04:30 PM"),
        ("doc_priya_nair", "Dr. Priya Nair", "Dermatologist", "MD Dermatology, FAAD", 8, 4.7, 231, 90, 75, "hosp_meadowbrook", False, "09:30 AM - 05:30 PM"),
        ("doc_marcus_patel", "Dr. Marcus Patel", "Orthopedic Surgeon", "MS Ortho, Fellowship Joint Reconstruction", 16, 4.8, 178, 130, 90, "hosp_vitalis", True, "09:00 AM - 05:00 PM"),
        ("doc_elena_rostova", "Dr. Elena Rostova", "Pediatrician", "MD Pediatrics, Board Certified", 12, 4.9, 349, 75, 60, "hosp_meadowbrook", False, "08:30 AM - 04:00 PM"),
        ("doc_samuel_okoro", "Dr. Samuel Okoro", "Neurologist", "MD, DM Neurology", 15, 4.8, 165, 140, 110, "hosp_st_jude", True, "10:00 AM - 06:00 PM"),
        ("doc_clara_gomez", "Dr. Clara Gomez", "Pulmonologist", "MD, FCCP Respiratory Medicine", 10, 4.7, 142, 105, 80, "hosp_vitalis", True, "09:00 AM - 04:30 PM"),
    ]

    for doc_id, name, spec, qual, exp, rating, reviews, fee_ip, fee_vid, hosp_id, er_avail, timings in doctors_data:
        if not db.get(Doctor, doc_id):
            db.add(
                Doctor(
                    id=doc_id,
                    full_name=name,
                    specialization=spec,
                    qualifications=qual,
                    experience_years=exp,
                    rating=rating,
                    review_count=reviews,
                    in_person_fee=fee_ip,
                    video_fee=fee_vid,
                    emergency_available=er_avail,
                )
            )
            db.add(
                DoctorHospitalAssignment(
                    id=f"dha_{doc_id}_{hosp_id}",
                    doctor_id=doc_id,
                    hospital_id=hosp_id,
                    is_primary=True,
                    consultation_timings=timings,
                    emergency_on_call=er_avail,
                )
            )
            db.add(
                DoctorAvailability(
                    id=f"dav_{doc_id}",
                    doctor_id=doc_id,
                    hospital_id=hosp_id,
                )
            )
            inserted["doctors"] += 1

    db.flush()

    ambulances_data = [
        ("amb_1", "hosp_st_jude", "IL-AMB-101", "Marcus Holloway", "+1 (555) 901-1101", "Advanced Life Support", "Available", 39.796, -89.648),
        ("amb_2", "hosp_vitalis", "IL-AMB-204", "Elena Vasquez", "+1 (555) 901-2204", "ICU Mobile Unit", "Available", 39.811, -89.619),
    ]
    for amb_id, hosp_id, veh, drv, phone, cat, status_str, lat, lng in ambulances_data:
        if not db.get(Ambulance, amb_id):
            db.add(
                Ambulance(
                    id=amb_id,
                    hospital_id=hosp_id,
                    vehicle_number=veh,
                    driver_name=drv,
                    driver_phone=phone,
                    category=cat,
                    availability_status=status_str,
                    current_latitude=lat,
                    current_longitude=lng,
                    current_location=to_wkt_point(lat, lng),
                )
            )
            inserted["ambulances"] += 1

    db.flush()

    if not db.get(Patient, "patient_primary"):
        db.add(
            Patient(
                id="patient_primary",
                full_name="Eleanor Vance",
                date_of_birth="1958-04-14",
                gender="Female",
                phone="+1 (555) 392-4812",
                email="eleanor.vance@mediconnect.demo",
                blood_group="O+",
                height_cm="165",
                weight_kg="66",
                address="742 Oakridge Ave, Springfield",
                emergency_contact_name="Marcus Vance",
                emergency_contact_relation="Son",
                emergency_contact_phone="+1 (555) 814-2900",
                allergies="Penicillin, Sulfa drugs",
                conditions="Type 2 Diabetes, Hypertension",
                emergency_instructions="Check blood glucose before administering dextrose.",
                qr_access_token="MC-QR-ELEANOR",
            )
        )
        inserted["patients"] += 1

    if settings.environment not in {"production","staging"}:
        dev_pass = settings.dev_seed_password
        pw_hash = hash_password(dev_pass)
        dev_users = [
            ("usr_patient_primary", "eleanor.vance@mediconnect.demo", "PATIENT", "Eleanor Vance", "+1 (555) 392-4812", "patient_primary", None, None, None),
            ("usr_hosp_admin_stjude", "admin@stjude.mediconnect.local", "HOSPITAL_ADMIN", "Dr. Rachel Sterling (Hospital Admin)", "+1 (555) 401-2200", None, None, "hosp_st_jude", None),
            ("usr_amb_staff_101", "ambulance101@mediconnect.local", "AMBULANCE_STAFF", "Marcus Holloway (EMT)", "+1 (555) 901-1101", None, None, "hosp_st_jude", "amb_1"),
            ("usr_doc_helena", "helena.carter@mediconnect.local", "DOCTOR", "Dr. Helena Carter", "+1 (555) 401-2201", None, "doc_helena_carter", "hosp_st_jude", None),
        ]
        for uid, email, role, fname, phone, pat_id, doc_id, hosp_id, amb_id in dev_users:
            if not db.get(User, uid):
                db.add(
                    User(
                        id=uid,
                        email=email,
                        password_hash=pw_hash,
                        role=role,
                        full_name=fname,
                        phone=phone,
                        linked_patient_id=pat_id,
                        linked_doctor_id=doc_id,
                        linked_hospital_id=hosp_id,
                        linked_ambulance_id=amb_id,
                        active=True,
                    )
                )
                inserted["users"] += 1
        db.flush()
        stjude = db.get(Hospital, "hosp_st_jude")
        if stjude and not stjude.admin_user_id:
            stjude.admin_user_id = "usr_hosp_admin_stjude"
        amb1 = db.get(Ambulance, "amb_1")
        if amb1 and not amb1.staff_user_id:
            amb1.staff_user_id = "usr_amb_staff_101"
        pat = db.get(Patient, "patient_primary")
        if pat and not pat.user_id:
            pat.user_id = "usr_patient_primary"

    from app.services.medical_systems_seed import seed_multi_system_ecosystem

    seed_multi_system_ecosystem(db)
    db.commit()
    return inserted



def seed_ecosystem_catalog(db: Session) -> dict[str, int]:
    """Explicit local fixtures only. Never called by app startup or production migrations."""
    import re

    from app.models.ecosystem import BloodBank, BloodInventory, Caretaker, HealthcareService, ServiceProvider
    from app.models.extended_features import ServiceCategory
    from app.routers.services import SERVICE_CATEGORIES

    settings = get_settings()
    if settings.environment not in {"test","testing","development","local"} or db.get_bind().dialect.name != "sqlite":
        raise RuntimeError("Use a disposable local SQLite database for ecosystem fixtures")
    data = json.loads(Path(__file__).with_name("ecosystem_demo.json").read_text())
    counts: dict[str,int] = {}

    def insert(model, values):
        if db.get(model,values["id"]) is None:
            db.add(model(**values))
            counts[model.__tablename__] = counts.get(model.__tablename__,0)+1

    def columns(model, item):
        return {name:v for k,v in item.items()
                if (name:=re.sub(r"(?<!^)(?=[A-Z])","_",k).lower()) in model.__table__.columns}

    # Preserve the existing, separate seven-category directory wherever it is seeded.
    if not db.query(ServiceCategory).first():
        for pos, category in enumerate(SERVICE_CATEGORIES):
            insert(ServiceCategory,dict(id=f"eco_{pos}",title=category,route="ServicesDirectory",sort_order=pos))

    for provider in data["providers"]:
        insert(ServiceProvider, {**columns(ServiceProvider,provider),**provider["coordinates"],
            "user_id":"eco_nurse" if provider["id"]=="prv_iv_care" else None})
    for service in data["services"]:
        insert(HealthcareService,columns(HealthcareService,service))
    for bank in data["bloodBanks"]:
        insert(BloodBank,{**columns(BloodBank,bank),**bank["coordinates"]})
        for item in bank["inventory"]:
            insert(BloodInventory,{**columns(BloodInventory,item),"blood_bank_id":bank["id"]})
    for ct in data["caretakers"]:
        price=ct["pricing"]
        insert(Caretaker,{**columns(Caretaker,ct),**ct["coordinates"],"daily_rate":price["daily"],
            "hourly_rate":price["hourly"],"monthly_rate":price["monthly"],"night_shift_rate":price["nightShift"],
            "user_id":"eco_caretaker" if ct["id"]=="ct_sunita" else None})
    password=hash_password(settings.dev_seed_password)
    for alias,role,assignment in [
        ("nurse","NURSE",dict(linked_provider_id="prv_iv_care")),
        ("caretaker","CARETAKER",dict(linked_caretaker_id="ct_sunita")),
        ("bloodbank","BLOOD_BANK_STAFF",dict(linked_blood_bank_id="bb_st_jude")),
        ("financeadmin","FINANCE_ADMIN",{}),("verifyadmin","VERIFICATION_ADMIN",{}),
        ("superadmin","SUPER_ADMIN",{}),("supportadmin","SUPPORT_ADMIN",{}),("opsadmin","OPERATIONS_ADMIN",{})
    ]:
        insert(User,dict(id=f"eco_{alias}",email=f"{alias}@mediconnect.demo",role=role,
                    full_name=f"Demo {alias}",password_hash=password,**assignment))
    db.commit()
    return counts

def import_legacy_sqlite(db: Session, sqlite_path: Optional[Path] = None) -> dict[str, int]:
    """Reads non-duplicate records from an exported legacy SQLite database if present."""
    target = sqlite_path or DEFAULT_LEGACY_SQLITE_PATH
    counts = {"hospitals": 0, "doctors": 0, "ambulances": 0}
    if not target.exists():
        return counts

    conn = sqlite3.connect(str(target))
    conn.row_factory = sqlite3.Row
    try:
        for row in conn.execute("SELECT * FROM Hospitals"):
            if not db.get(Hospital, row["id"]):
                db.add(
                    Hospital(
                        id=row["id"],
                        name=row["name"],
                        address=row["address"],
                        city=row["city"],
                        area=row["area"],
                        pin_code=row["pin_code"],
                        latitude=row["latitude"],
                        longitude=row["longitude"],
                        location=to_wkt_point(row["latitude"], row["longitude"]),
                        phone=row["phone"],
                        email=row["email"],
                        description=row["description"],
                        operating_hours=row["operating_hours"],
                        is_open=bool(row["is_open"]),
                        emergency_available=bool(row["emergency_available"]),
                    )
                )
                counts["hospitals"] += 1

        for row in conn.execute("SELECT * FROM Doctors"):
            if not db.get(Doctor, row["id"]):
                langs = ["English"]
                try:
                    langs = json.loads(row["languages_json"] or '["English"]')
                except Exception:
                    pass
                db.add(
                    Doctor(
                        id=row["id"],
                        full_name=row["full_name"],
                        specialization=row["specialization"],
                        qualifications=row["qualifications"],
                        experience_years=row["experience_years"],
                        rating=row["rating"],
                        review_count=row["review_count"],
                        in_person_fee=row["in_person_fee"],
                        video_fee=row["video_fee"],
                        phone=row["phone"],
                        photo_url=row["photo_url"],
                        languages=langs,
                        emergency_available=bool(row["emergency_available"]),
                    )
                )
                counts["doctors"] += 1

        for row in conn.execute("SELECT * FROM Ambulances"):
            if not db.get(Ambulance, row["id"]):
                lat, lng = row["current_latitude"], row["current_longitude"]
                db.add(
                    Ambulance(
                        id=row["id"],
                        hospital_id=row["hospital_id"],
                        vehicle_number=row["vehicle_number"],
                        driver_name=row["driver_name"],
                        driver_phone=row["driver_phone"],
                        category=row["category"],
                        availability_status=row["availability_status"],
                        current_latitude=lat,
                        current_longitude=lng,
                        current_location=to_wkt_point(lat, lng) if lat is not None and lng is not None else None,
                    )
                )
                counts["ambulances"] += 1
        db.commit()
    finally:
        conn.close()
    return counts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed baseline catalog and optionally import legacy SQLite records.")
    parser.add_argument("--sqlite-path", type=Path, default=None, help="Path to exported legacy SQLite database.")
    args = parser.parse_args()
    with SessionLocal() as session:
        seeded = seed_baseline_catalog(session)
        migrated = import_legacy_sqlite(session, args.sqlite_path)
        print("Baseline seeded:", seeded)
        print("Legacy SQLite migrated:", migrated)
