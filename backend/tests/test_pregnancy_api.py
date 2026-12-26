"""Tests for additive Pregnancy Care & Maternity Journey API, RBAC female gate, and triage engine."""
from datetime import date, timedelta
import os
from pathlib import Path
import tempfile

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app as fastapi_app
from app.models.domain import Patient, User
import app.models.pregnancy  # noqa: F401
from app.services.pregnancy_service import (
    RED_FLAG_RULES,
    evaluate_symptoms,
    is_female_gender,
    sync_pregnancy_dates,
)


@pytest.fixture()
def pregnancy_client():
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

    # Seed female, male, and unset-gender patient users
    pw = hash_password("TestPass@2026")
    with TestingSession.begin() as db:
        for uid, pid, email, name, gender in (
            ("usr_f", "pat_f", "female@test.local", "Maya Rao", "Female"),
            ("usr_m", "pat_m", "male@test.local", "Arjun Rao", "Male"),
            ("usr_u", "pat_u", "unset@test.local", "Alex Rao", None),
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
            db.add(
                Patient(
                    id=pid,
                    user_id=uid,
                    full_name=name,
                    email=email,
                    gender=gender,
                )
            )

    prev_env = get_settings().environment
    with TestClient(fastapi_app) as client:
        yield client

    fastapi_app.dependency_overrides.clear()
    engine.dispose()
    get_settings().environment = prev_env
    Path(db_path).unlink(missing_ok=True)


def _auth_header(client: TestClient, email: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": "TestPass@2026"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_deterministic_triage_and_date_sync_units():
    assert is_female_gender("Female") is True
    assert is_female_gender(" woman ") is True
    assert is_female_gender("F") is True
    assert is_female_gender("Male") is False
    assert is_female_gender(None) is False
    assert is_female_gender("Other") is False

    ref_today = date(2026, 12, 26)
    synced = sync_pregnancy_dates(current_week=12, today=ref_today)
    lmp = date.fromisoformat(synced["lmpDate"])
    edd = date.fromisoformat(synced["eddDate"])
    assert (edd - lmp) == timedelta(days=280)
    assert synced["trimester"] == 1

    # GREEN routine
    assert evaluate_symptoms(["mild_nausea", "mild_fatigue"], "Mild", 8)["triageLevel"] == "GREEN"

    # AMBER prompt OB-GYN signs
    for code in ("persistent_nausea", "painful_urination", "palms_soles_itching"):
        assert evaluate_symptoms([code], "Mild", 20)["triageLevel"] == "AMBER", code
    assert evaluate_symptoms(["mild_fatigue"], "Severe", 20)["triageLevel"] == "AMBER"

    # RED: every CDC HEAR HER warning sign must escalate immediately to RED
    for code in RED_FLAG_RULES:
        res = evaluate_symptoms([code], "Mild", 30)
        assert res["triageLevel"] == "RED", f"Expected RED for {code}"
        assert code in res["matchedFlags"]


def test_male_and_unset_patients_receive_403_on_every_pregnancy_endpoint(pregnancy_client: TestClient):
    expected_msg = "Pregnancy care mode is only available for female profiles."
    calls = [
        ("GET", "/api/v1/pregnancy/profile", None),
        ("POST", "/api/v1/pregnancy/profile", {"isActive": True, "currentWeek": 12}),
        ("PATCH", "/api/v1/pregnancy/week", {"currentWeek": 20}),
        ("GET", "/api/v1/pregnancy/guidance?week=20", None),
        ("GET", "/api/v1/pregnancy/visits", None),
        ("POST", "/api/v1/pregnancy/visits/toggle", {"visitCode": "visit_booking", "completed": True}),
        ("GET", "/api/v1/pregnancy/supplements?date=2026-12-26", None),
        ("POST", "/api/v1/pregnancy/supplements/toggle", {"date": "2026-12-26", "supplementCode": "folic_acid", "taken": True}),
        ("GET", "/api/v1/pregnancy/symptoms", None),
        ("POST", "/api/v1/pregnancy/symptoms", {"symptoms": ["mild_nausea"], "severity": "Mild"}),
        ("GET", "/api/v1/pregnancy/kicks", None),
        ("POST", "/api/v1/pregnancy/kicks", {"kickCount": 10, "durationSeconds": 1800}),
    ]

    for email in ("male@test.local", "unset@test.local"):
        headers = _auth_header(pregnancy_client, email)
        for method, path, body in calls:
            res = pregnancy_client.request(method, path, headers=headers, json=body)
            assert res.status_code == 403, f"{email} {method} {path} -> {res.status_code}: {res.text}"
            data = res.json()
            assert data.get("detail") == expected_msg
            assert data.get("error") == expected_msg


def test_female_patient_full_pregnancy_lifecycle(pregnancy_client: TestClient):
    headers = _auth_header(pregnancy_client, "female@test.local")

    # 1. Activate week 12 with Rh-negative & high-risk
    created = pregnancy_client.post(
        "/api/v1/pregnancy/profile",
        headers=headers,
        json={"isActive": True, "currentWeek": 12, "rhStatus": "Negative", "isHighRisk": True},
    )
    assert created.status_code == 200, created.text
    prof = created.json()
    assert prof["isActive"] is True
    assert prof["currentWeek"] == 12
    assert prof["trimester"] == 1
    assert prof["rhStatus"] == "Negative"
    assert prof["isHighRisk"] is True

    # 2. Fetch week 28 guidance -> Rh-negative Anti-D highlighted + kick counter unlocked
    guide = pregnancy_client.get("/api/v1/pregnancy/guidance?week=28", headers=headers)
    assert guide.status_code == 200
    g_data = guide.json()
    assert g_data["kickCounterUnlocked"] is True
    assert g_data["leftSideSleepActive"] is True
    assert g_data["highRiskReminder"]
    anti_d = next(v for v in g_data["supplements"]["vaccinations"] if v["code"] == "anti_d")
    assert anti_d["highlight"] is True

    # 3. Patch week to 34 -> childbirth readiness unlocked
    patched = pregnancy_client.patch("/api/v1/pregnancy/week", headers=headers, json={"currentWeek": 34})
    assert patched.status_code == 200
    assert patched.json()["currentWeek"] == 34
    assert patched.json()["trimester"] == 3

    guide34 = pregnancy_client.get("/api/v1/pregnancy/guidance?week=34", headers=headers).json()
    assert guide34["childbirthReadinessUnlocked"] is True

    # 4. Toggle supplement & read back
    supp = pregnancy_client.post(
        "/api/v1/pregnancy/supplements/toggle",
        headers=headers,
        json={"date": "2026-12-26", "supplementCode": "iron_folate", "taken": True},
    )
    assert supp.status_code == 200
    assert supp.json()["taken"] is True
    supps_list = pregnancy_client.get("/api/v1/pregnancy/supplements?date=2026-12-26", headers=headers).json()
    assert any(s["supplementCode"] == "iron_folate" and s["taken"] for s in supps_list["supplements"])

    # 5. Toggle visit & read back
    vis = pregnancy_client.post(
        "/api/v1/pregnancy/visits/toggle",
        headers=headers,
        json={"visitCode": "visit_anomaly", "completed": True, "visitDate": "2026-11-15", "notes": "Normal scan"},
    )
    assert vis.status_code == 200
    visits_list = pregnancy_client.get("/api/v1/pregnancy/visits", headers=headers).json()["visits"]
    assert any(v["visitCode"] == "visit_anomaly" and v["completed"] and v["notes"] == "Normal scan" for v in visits_list)

    # 6. Log symptoms (RED escalation) & read back
    sym = pregnancy_client.post(
        "/api/v1/pregnancy/symptoms",
        headers=headers,
        json={"symptoms": ["severe_headache", "vision_changes"], "severity": "Severe", "notes": "Demo check"},
    )
    assert sym.status_code == 200
    assert sym.json()["triageLevel"] == "RED"
    assert len(pregnancy_client.get("/api/v1/pregnancy/symptoms", headers=headers).json()["symptoms"]) == 1

    # 7. Log kick session & read back
    kick = pregnancy_client.post(
        "/api/v1/pregnancy/kicks",
        headers=headers,
        json={"gestationalWeek": 34, "kickCount": 10, "durationSeconds": 1500},
    )
    assert kick.status_code == 200
    assert kick.json()["reducedMovementFlag"] is False
    kicks_list = pregnancy_client.get("/api/v1/pregnancy/kicks", headers=headers).json()["sessions"]
    assert len(kicks_list) == 1

    # 8. Deactivate safely -> history preserved!
    deact = pregnancy_client.post(
        "/api/v1/pregnancy/profile",
        headers=headers,
        json={"isActive": False, "rhStatus": "Negative", "isHighRisk": True},
    )
    assert deact.status_code == 200
    assert deact.json()["isActive"] is False
    assert len(pregnancy_client.get("/api/v1/pregnancy/visits", headers=headers).json()["visits"]) == 1
    assert len(pregnancy_client.get("/api/v1/pregnancy/symptoms", headers=headers).json()["symptoms"]) == 1
    assert len(pregnancy_client.get("/api/v1/pregnancy/kicks", headers=headers).json()["sessions"]) == 1
