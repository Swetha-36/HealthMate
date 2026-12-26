"""Tests for additive Medicine Refill / Low-Stock Counter API and idempotent dose decrement."""
import os
from pathlib import Path
import tempfile

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.rate_limit import limiter
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app as fastapi_app
from app.models.domain import Patient, User


@pytest.fixture()
def refill_client():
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
    limiter.reset()

    pw = hash_password("TestPass@2026")
    with TestingSession.begin() as db:
        for uid, pid, email, name in (
            ("usr_ra", "pat_ra", "refill_a@test.local", "Eleanor Refill"),
            ("usr_rb", "pat_rb", "refill_b@test.local", "Other Patient"),
        ):
            db.add(
                User(
                    id=uid,
                    email=email,
                    password_hash=pw,
                    role="PATIENT",
                    full_name=name,
                    linked_patient_id=pid,
                    active=True,
                )
            )
            db.flush()
            db.add(Patient(id=pid, user_id=uid, full_name=name, email=email, gender="Female"))

    with TestClient(fastapi_app) as client:
        yield client

    fastapi_app.dependency_overrides.clear()
    engine.dispose()
    Path(db_path).unlink(missing_ok=True)


def _auth(client: TestClient, email: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": "TestPass@2026"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_medicine_refill_auto_decrement_idempotency_and_null_safety(refill_client: TestClient):
    ha = _auth(refill_client, "refill_a@test.local")
    hb = _auth(refill_client, "refill_b@test.local")

    # 1. Tracked medicine: pillsRemaining=3, refillThreshold=5
    created = refill_client.post(
        "/api/v1/medicines",
        headers=ha,
        json={
            "name": "Metformin HCl",
            "dosage": "500 mg",
            "type": "Tablet",
            "frequency": "Twice daily",
            "timings": ["08:00", "20:00"],
            "pillsRemaining": 3,
            "refillThreshold": 5,
        },
    )
    assert created.status_code == 201, created.text
    med = created.json()["medicine"]
    med_id = med["id"]
    assert med["pillsRemaining"] == 3
    assert med["refillThreshold"] == 5

    # 2. Mark dose Taken -> decrements 3 -> 2
    d1 = refill_client.post(
        f"/api/v1/medicines/{med_id}/doses",
        headers=ha,
        json={"date": "2026-12-26", "scheduledTime": "08:00", "status": "Taken"},
    )
    assert d1.status_code == 201, d1.text
    assert d1.json()["medicine"]["pillsRemaining"] == 2

    # 3. Duplicate Taken on same slot -> idempotent (stays 2)
    d2 = refill_client.post(
        f"/api/v1/medicines/{med_id}/doses",
        headers=ha,
        json={"date": "2026-12-26", "scheduledTime": "08:00", "status": "Taken"},
    )
    assert d2.status_code == 201, d2.text
    assert d2.json()["medicine"]["pillsRemaining"] == 2

    # 4. Different slot Taken -> decrements 2 -> 1
    d3 = refill_client.post(
        f"/api/v1/medicines/{med_id}/doses",
        headers=ha,
        json={"date": "2026-12-26", "scheduledTime": "20:00", "status": "Taken"},
    )
    assert d3.status_code == 201, d3.text
    assert d3.json()["medicine"]["pillsRemaining"] == 1

    # 5. Another patient cannot refill -> 403
    forbidden = refill_client.post(
        f"/api/v1/medicines/{med_id}/refill",
        headers=hb,
        json={"addCount": 30},
    )
    assert forbidden.status_code == 403

    # 6. Refill addCount=30 -> 31
    refilled = refill_client.post(
        f"/api/v1/medicines/{med_id}/refill",
        headers=ha,
        json={"addCount": 30},
    )
    assert refilled.status_code == 200, refilled.text
    assert refilled.json()["medicine"]["pillsRemaining"] == 31

    # 7. Refill setCount=10 -> 10
    set_refill = refill_client.post(
        f"/api/v1/medicines/{med_id}/refill",
        headers=ha,
        json={"setCount": 10},
    )
    assert set_refill.status_code == 200, set_refill.text
    assert set_refill.json()["medicine"]["pillsRemaining"] == 10

    # 8. Untracked medicine (no pillsRemaining) -> stays None, zero errors on Taken
    untracked = refill_client.post(
        "/api/v1/medicines",
        headers=ha,
        json={
            "name": "Vitamin C",
            "dosage": "500 mg",
            "type": "Tablet",
            "frequency": "Once daily",
            "timings": ["09:00"],
        },
    )
    assert untracked.status_code == 201, untracked.text
    u_med = untracked.json()["medicine"]
    assert u_med["pillsRemaining"] is None
    u_dose = refill_client.post(
        f"/api/v1/medicines/{u_med['id']}/doses",
        headers=ha,
        json={"date": "2026-12-26", "scheduledTime": "09:00", "status": "Taken"},
    )
    assert u_dose.status_code == 201
    assert u_dose.json()["medicine"]["pillsRemaining"] is None
