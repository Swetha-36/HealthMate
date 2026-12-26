"""Tests for all extended frontend demo backend tables, catalogs, RBAC, and CRUD endpoints."""
import os
from pathlib import Path
import tempfile

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app as fastapi_app
from app.models.domain import Patient, User
import app.models.extended_features  # noqa: F401
from scripts.seed_extended_catalog import seed_extended_catalog


@pytest.fixture()
def ext_client():
    fd, db_path = tempfile.mkstemp(suffix=".sqlite")
    os.close(fd)
    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    fastapi_app.dependency_overrides[get_db] = override_get_db

    with TestingSession() as db:
        counts_first = seed_extended_catalog(db)
        counts_second = seed_extended_catalog(db)
        assert counts_first == counts_second
        assert counts_first["medical_domains"] == 12
        assert counts_first["pediatric_hospitals"] == 5
        assert counts_first["pediatric_doctors"] == 40
        assert counts_first["pediatric_problems"] == 16
        assert counts_first["childcare_otc_medications"] == 12
        assert counts_first["childhood_vaccines"] == 15
        assert counts_first["service_categories"] == 7
        assert counts_first["service_items"] > 0

        pw = hash_password("ExtPass@2026")
        db.add(
            User(
                id="usr_ext_pat",
                email="ext.patient@test.local",
                password_hash=pw,
                role="PATIENT",
                full_name="Parent Demo",
                linked_patient_id="pat_ext",
                active=True,
            )
        )
        db.flush()
        db.add(Patient(id="pat_ext", user_id="usr_ext_pat", full_name="Parent Demo", gender="Female"))
        db.commit()

    with TestClient(fastapi_app) as client:
        yield client

    fastapi_app.dependency_overrides.clear()
    engine.dispose()
    Path(db_path).unlink(missing_ok=True)


def _auth(client: TestClient) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": "ext.patient@test.local", "password": "ExtPass@2026"})
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_taxonomy_childcare_and_services_catalog_endpoints(ext_client: TestClient):
    # Taxonomy
    all_doms = ext_client.get("/api/v1/taxonomy/domains").json()["domains"]
    assert len(all_doms) == 12
    ped_doms = ext_client.get("/api/v1/taxonomy/domains?category=Pediatrics").json()["domains"]
    assert len(ped_doms) == 5
    adult_doms = ext_client.get("/api/v1/taxonomy/domains?category=Adult").json()["domains"]
    assert len(adult_doms) == 7

    ped_specs = ext_client.get("/api/v1/childcare/specialties").json()["specialties"]
    assert len(ped_specs) == 39

    compat = ext_client.get("/api/v1/specializations").json()
    assert len(compat["domains"]) == 12
    assert len(compat["specialties"]) >= 39

    # Symptom subTag search on pediatric doctors
    heart = ext_client.get("/api/v1/childcare/doctors?query=hole+in+heart").json()["doctors"]
    assert any(d["specialization"] == "Pediatric Cardiology" for d in heart)

    probs = ext_client.get("/api/v1/childcare/problems?ageBand=0-1y").json()["problems"]
    assert len(probs) > 0

    otc = ext_client.get("/api/v1/childcare/otc-medications?category=Fever+%26+Pain").json()["medications"]
    assert len(otc) >= 1
    assert all(m["prescriptionRequired"] is False for m in otc)

    vacs = ext_client.get("/api/v1/childcare/vaccines?q=Polio").json()["vaccines"]
    assert len(vacs) >= 1

    hosps = ext_client.get("/api/v1/childcare/hospitals").json()["hospitals"]
    assert len(hosps) == 5

    # Services directory search
    cats = ext_client.get("/api/v1/services/categories").json()["categories"]
    assert len(cats) == 7
    home_care = ext_client.get("/api/v1/services/categories/HomeHealthcare").json()
    assert len(home_care["items"]) > 0
    searched = ext_client.get("/api/v1/services/search?q=wheelchair").json()
    assert len(searched["categories"]) >= 1

    # Medmini status
    mm = ext_client.get("/api/v1/medmini/status").json()
    assert mm["name"] == "Medmini"
    assert "PregnancyCareHub" in mm["allowedRoutes"]
    assert "ChildcareVaccines" in mm["allowedRoutes"]


def test_patient_preferences_vaccines_ped_appointments_inquiries_and_search_history(ext_client: TestClient):
    # Anonymous access must be denied on patient-scoped endpoints
    assert ext_client.get("/api/v1/childcare/preferences").status_code == 401
    assert ext_client.get("/api/v1/childcare/appointments").status_code == 401
    assert ext_client.get("/api/v1/patients/me/recent-searches").status_code == 401
    assert ext_client.get("/api/v1/medicines/reminder-settings").status_code == 401

    headers = _auth(ext_client)

    # Childcare preferences
    pref = ext_client.put(
        "/api/v1/childcare/preferences",
        headers=headers,
        json={"enabled": True, "ageBand": "1-3y"},
    )
    assert pref.status_code == 200
    assert pref.json()["enabled"] is True
    assert ext_client.get("/api/v1/childcare/preferences", headers=headers).json()["ageBand"] == "1-3y"

    # Vaccine review toggle
    first_vac = ext_client.get("/api/v1/childcare/vaccines").json()["vaccines"][0]
    rev = ext_client.post(
        "/api/v1/childcare/vaccine-reviews/toggle",
        headers=headers,
        json={"vaccineId": first_vac["id"], "reviewed": True, "notes": "Asked pediatrician"},
    )
    assert rev.status_code == 200
    assert len(ext_client.get("/api/v1/childcare/vaccine-reviews", headers=headers).json()["reviews"]) == 1

    # Pediatric appointment booking, conflict 409, reschedule, cancel
    avail_before = ext_client.get(
        "/api/v1/childcare/doctors/doc_ped_aarav_mehta/availability?date=2027-04-15&consultationType=In-Person"
    ).json()["availableSlots"]
    assert "09:30" in avail_before or len(avail_before) > 0
    slot = avail_before[0]

    booked = ext_client.post(
        "/api/v1/childcare/appointments",
        headers=headers,
        json={
            "doctorId": "doc_ped_aarav_mehta",
            "date": "2027-04-15",
            "time": slot,
            "consultationType": "In-Person",
            "reason": "Well-child checkup",
        },
    )
    assert booked.status_code == 201, booked.text
    appt_id = booked.json()["id"]

    # Double-booking same slot must return 409 Conflict
    dup = ext_client.post(
        "/api/v1/childcare/appointments",
        headers=headers,
        json={"doctorId": "doc_ped_aarav_mehta", "date": "2027-04-15", "time": slot, "consultationType": "In-Person"},
    )
    assert dup.status_code == 409

    if len(avail_before) > 1:
        next_slot = avail_before[1]
        resched = ext_client.post(
            f"/api/v1/childcare/appointments/{appt_id}/reschedule",
            headers=headers,
            json={"date": "2027-04-16", "time": next_slot},
        )
        assert resched.status_code == 200
        assert resched.json()["date"] == "2027-04-16"

    cancelled = ext_client.post(
        f"/api/v1/childcare/appointments/{appt_id}/cancel",
        headers=headers,
        json={"reason": "Demo cancel"},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "Cancelled"

    # Service inquiry for coming_soon service
    inq = ext_client.post(
        "/api/v1/services/inquiries",
        headers=headers,
        json={"routeKey": "HomeHealthcare", "itemCode": "physiotherapy", "notes": "Need home session"},
    )
    assert inq.status_code == 201
    assert inq.json()["status"] == "INTEREST_RECORDED"
    assert len(ext_client.get("/api/v1/services/inquiries", headers=headers).json()["inquiries"]) == 1

    # Recent searches CRUD
    ext_client.post("/api/v1/patients/me/recent-searches", headers=headers, json={"query": "Cardiology", "scope": "doctors"})
    ext_client.post("/api/v1/patients/me/recent-searches", headers=headers, json={"query": "hole in heart", "scope": "doctors"})
    ext_client.post("/api/v1/patients/me/recent-searches", headers=headers, json={"query": "cardiology", "scope": "doctors"})
    searches = ext_client.get("/api/v1/patients/me/recent-searches?scope=doctors", headers=headers).json()["searches"]
    assert len(searches) == 2
    assert searches[0].lower() == "cardiology"
    ext_client.delete("/api/v1/patients/me/recent-searches/Cardiology?scope=doctors", headers=headers)
    assert len(ext_client.get("/api/v1/patients/me/recent-searches?scope=doctors", headers=headers).json()["searches"]) == 1
    ext_client.delete("/api/v1/patients/me/recent-searches?scope=doctors", headers=headers)
    assert ext_client.get("/api/v1/patients/me/recent-searches?scope=doctors", headers=headers).json()["searches"] == []

    # Medicine reminder settings
    rem = ext_client.put(
        "/api/v1/medicines/reminder-settings",
        headers=headers,
        json={
            "soundEnabled": True,
            "vibrationEnabled": False,
            "vibrationPattern": "gentle",
            "snoozeMinutesDefault": 20,
            "quietHoursStart": "22:00",
            "quietHoursEnd": "06:30",
        },
    )
    assert rem.status_code == 200
    assert rem.json()["vibrationPattern"] == "gentle"
    assert ext_client.get("/api/v1/medicines/reminder-settings", headers=headers).json()["snoozeMinutesDefault"] == 20
