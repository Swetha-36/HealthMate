"""Backend API tests for Verified Home Caretakers, Nursing, Physio & Hospital Companions."""
import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.rate_limit import limiter
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app as fastapi_app
from app.models.domain import Patient, User


@pytest.fixture()
def home_care_client():
    fd, db_path = tempfile.mkstemp(suffix="_home_care.sqlite")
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
    limiter.reset()

    pw = hash_password("DemoCare@2026")
    with TestingSession.begin() as db:
        db.add(
            User(
                id="u_hc_1",
                email="parent.hc@test.local",
                password_hash=pw,
                role="PATIENT",
                full_name="Eleanor Vance",
                linked_patient_id="p_hc_1",
                active=True,
            )
        )
        db.add(
            User(
                id="u_hc_2",
                email="other.hc@test.local",
                password_hash=pw,
                role="PATIENT",
                full_name="Other User",
                linked_patient_id="p_hc_2",
                active=True,
            )
        )
        db.flush()
        db.add(Patient(id="p_hc_1", user_id="u_hc_1", full_name="Eleanor Vance", email="parent.hc@test.local", gender="Female"))
        db.add(Patient(id="p_hc_2", user_id="u_hc_2", full_name="Other User", email="other.hc@test.local", gender="Male"))

    try:
        with TestClient(fastapi_app) as client:
            yield client
    finally:
        fastapi_app.dependency_overrides.clear()
        limiter.reset()
        engine.dispose()
        Path(db_path).unlink(missing_ok=True)


def _login(client: TestClient, email: str) -> str:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "DemoCare@2026"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def test_home_care_provider_filters_clinical_scope_and_otp_lifecycle(home_care_client):
    client = home_care_client
    headers = {"Authorization": f"Bearer {_login(client, 'parent.hc@test.local')}"}
    other_headers = {"Authorization": f"Bearer {_login(client, 'other.hc@test.local')}"}

    # 1. All 8 providers seeded
    all_prov = client.get("/api/v1/home-care/providers", headers=headers)
    assert all_prov.status_code == 200, all_prov.text
    providers = all_prov.json()["providers"]
    assert len(providers) == 8

    # 2. Language + gender + category filtering
    hc_resp = client.get(
        "/api/v1/home-care/providers?category=hospital_companion&language=Telugu&gender=female",
        headers=headers,
    )
    assert hc_resp.status_code == 200
    companions = hc_resp.json()["providers"]
    assert len(companions) == 1
    companion = companions[0]
    assert companion["clinicalTier"] == "non_clinical"
    assert "does not administer IV" in companion["scopeNotice"]

    # 3. Book Hospital Companion linked to an appointment
    created = client.post(
        "/api/v1/home-care/bookings",
        headers=headers,
        json={
            "patientName": "Dad (Raghav Rao)",
            "linkedAppointmentId": "appt_demo_123",
            "providerId": companion["id"],
            "bookingMode": "per_trip",
            "scheduledDate": "2026-12-27",
            "startTime": "09:30",
            "serviceAddress": "Banjara Hills, Road 12, Hyderabad",
            "hospitalName": "Apollo Hospitals Gate 2",
            "careInstructions": "Prefers Telugu, needs wheelchair.",
            "consentFamilyUpdates": True,
        },
    )
    assert created.status_code == 201, created.text
    booking = created.json()
    bid = booking["id"]
    otp = booking["arrivalOtp"]
    assert len(otp) == 4
    assert booking["status"] == "confirmed"

    # 4. Ownership RBAC -> 403 for other user
    assert client.get(f"/api/v1/home-care/bookings/{bid}", headers=other_headers).status_code == 403
    assert (
        client.post(
            f"/api/v1/home-care/bookings/{bid}/logs",
            headers=other_headers,
            json={"eventType": "note", "title": "Unauthorized"},
        ).status_code
        == 403
    )

    # 5. Wrong arrival OTP -> HTTP 422
    bad_otp = client.post(
        f"/api/v1/home-care/bookings/{bid}/logs",
        headers=headers,
        json={
            "eventType": "arrived",
            "title": "Arrived",
            "transitionStatus": "in_progress",
            "arrivalOtp": "0000" if otp != "0000" else "9999",
        },
    )
    assert bad_otp.status_code == 422

    # 6. Correct OTP -> in_progress + care log appended
    ok_otp = client.post(
        f"/api/v1/home-care/bookings/{bid}/logs",
        headers=headers,
        json={
            "eventType": "arrived",
            "title": "Met Dad at Apollo Gate 2 (OTP verified)",
            "transitionStatus": "in_progress",
            "arrivalOtp": otp,
        },
    )
    assert ok_otp.status_code == 200, ok_otp.text
    assert ok_otp.json()["status"] == "in_progress"
    assert len(ok_otp.json()["careLogs"]) == 2

    # 7. Request replacement -> safeguarding escalation logged
    rep = client.post(
        f"/api/v1/home-care/bookings/{bid}/request-replacement",
        headers=headers,
        json={"reason": "Companion delayed beyond 25 minutes", "urgency": "urgent"},
    )
    assert rep.status_code == 200, rep.text
    assert rep.json()["status"] == "replacement_requested"
    assert any(entry["eventType"] == "escalation" for entry in rep.json()["careLogs"])
