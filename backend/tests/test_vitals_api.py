"""Tests for Vitals & Biomarker Trend Hub API, ownership isolation, and pregnancy-aware BP alert."""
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
import app.models.pregnancy  # noqa: F401
import app.models.vitals  # noqa: F401
from app.services.vitals_service import PREGNANCY_BP_WARNING, classify_vital


@pytest.fixture()
def vitals_client():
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
        for uid, pid, email, name, gender in (
            ("usr_va", "pat_va", "patient_a@test.local", "Elena Test", "Female"),
            ("usr_vb", "pat_vb", "patient_b@test.local", "Ravi Test", "Male"),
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
            db.add(Patient(id=pid, user_id=uid, full_name=name, email=email, gender=gender))

    with TestClient(fastapi_app) as client:
        yield client

    fastapi_app.dependency_overrides.clear()
    engine.dispose()
    Path(db_path).unlink(missing_ok=True)


def _auth(client: TestClient, email: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": "TestPass@2026"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_classify_vital_boundaries_and_pregnancy_warning():
    assert classify_vital("BP", 118, 76)["statusLevel"] == "GREEN"
    assert classify_vital("BP", 124, 78)["statusLevel"] == "AMBER"
    assert classify_vital("BP", 132, 78)["statusLevel"] == "AMBER"
    assert classify_vital("BP", 142, 92)["statusLevel"] == "RED"
    assert classify_vital("BP", 142, 92, is_pregnant=True)["pregnancyWarning"] == PREGNANCY_BP_WARNING
    assert classify_vital("BP", 182, 122)["statusLabel"] == "Crisis"

    assert classify_vital("GLUCOSE", 65, context="Fasting")["statusLevel"] == "RED"
    assert classify_vital("GLUCOSE", 92, context="Fasting")["statusLevel"] == "GREEN"
    assert classify_vital("GLUCOSE", 112, context="Fasting")["statusLevel"] == "AMBER"
    assert classify_vital("GLUCOSE", 135, context="Fasting")["statusLevel"] == "RED"
    assert classify_vital("GLUCOSE", 135, context="Post-Meal")["statusLevel"] == "GREEN"
    assert classify_vital("GLUCOSE", 175, context="Post-Meal")["statusLevel"] == "AMBER"
    assert classify_vital("GLUCOSE", 215, context="Random")["statusLevel"] == "RED"

    assert classify_vital("HEART_RATE", 72)["statusLevel"] == "GREEN"
    assert classify_vital("HEART_RATE", 54)["statusLevel"] == "AMBER"
    assert classify_vital("HEART_RATE", 120)["statusLevel"] == "RED"

    assert classify_vital("SPO2", 98)["statusLevel"] == "GREEN"
    assert classify_vital("SPO2", 93)["statusLevel"] == "AMBER"
    assert classify_vital("SPO2", 89)["statusLevel"] == "RED"

    assert classify_vital("WEIGHT", 66.2)["statusLevel"] == "INFO"


def test_vitals_crud_ownership_isolation_and_pregnancy_bp_alert(vitals_client: TestClient):
    ha = _auth(vitals_client, "patient_a@test.local")
    hb = _auth(vitals_client, "patient_b@test.local")

    # Invalid BP (diastolic >= systolic) rejected
    bad = vitals_client.post(
        "/api/v1/vitals",
        headers=ha,
        json={"metricType": "BP", "valuePrimary": 110, "valueSecondary": 120},
    )
    assert bad.status_code == 422

    # Log BP, Glucose, Weight, HR, SpO2 for patient A
    bp = vitals_client.post(
        "/api/v1/vitals",
        headers=ha,
        json={"metricType": "BP", "valuePrimary": 118, "valueSecondary": 76, "context": "Resting"},
    )
    assert bp.status_code == 201, bp.text
    bp_id = bp.json()["reading"]["id"]
    assert bp.json()["reading"]["statusLevel"] == "GREEN"

    vitals_client.post("/api/v1/vitals", headers=ha, json={"metricType": "WEIGHT", "valuePrimary": 66.5})
    vitals_client.post("/api/v1/vitals", headers=ha, json={"metricType": "WEIGHT", "valuePrimary": 66.0})
    vitals_client.post(
        "/api/v1/vitals",
        headers=ha,
        json={"metricType": "GLUCOSE", "valuePrimary": 104, "context": "Fasting"},
    )
    vitals_client.post("/api/v1/vitals", headers=ha, json={"metricType": "HEART_RATE", "valuePrimary": 74})
    vitals_client.post("/api/v1/vitals", headers=ha, json={"metricType": "SPO2", "valuePrimary": 98})

    listed = vitals_client.get("/api/v1/vitals?days=30", headers=ha)
    assert listed.status_code == 200
    body = listed.json()
    assert len(body["readings"]) == 6
    assert set(body["latestByMetric"].keys()) == {"BP", "WEIGHT", "GLUCOSE", "HEART_RATE", "SPO2"}
    assert body["summary"]["amberAlerts"] == 1

    bp_only = vitals_client.get("/api/v1/vitals?metricType=BP&days=7", headers=ha)
    assert bp_only.status_code == 200
    assert len(bp_only.json()["readings"]) == 1

    # Patient B cannot see or delete Patient A's readings
    b_list = vitals_client.get("/api/v1/vitals", headers=hb)
    assert b_list.status_code == 200
    assert b_list.json()["readings"] == []

    forbidden = vitals_client.delete(f"/api/v1/vitals/{bp_id}", headers=hb)
    assert forbidden.status_code == 403

    # Activate Pregnancy Mode for Patient A and verify BP >= 140/90 emits preeclampsia warning
    preg = vitals_client.post(
        "/api/v1/pregnancy/profile",
        headers=ha,
        json={"isActive": True, "currentWeek": 28, "rhStatus": "Positive"},
    )
    assert preg.status_code == 200

    high_bp = vitals_client.post(
        "/api/v1/vitals",
        headers=ha,
        json={"metricType": "BP", "valuePrimary": 144, "valueSecondary": 92},
    )
    assert high_bp.status_code == 201
    assert high_bp.json()["alert"]["statusLevel"] == "RED"
    assert high_bp.json()["alert"]["pregnancyWarning"] == PREGNANCY_BP_WARNING

    # Patient A deletes own reading cleanly
    deleted = vitals_client.delete(f"/api/v1/vitals/{bp_id}", headers=ha)
    assert deleted.status_code == 200
    assert deleted.json()["deleted"] is True
