"""Automated tests for the Newborn Screening (NBS), Neonatal Jaundice & Birth-Condition Ecosystem."""
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.domain import Notification, User
from scripts.seed_and_migrate import seed_baseline_catalog


@pytest.fixture()
def nbs_env(tmp_path: Path) -> Generator[tuple[TestClient, sessionmaker], None, None]:
    db_path = tmp_path / "test_newborn_screening.sqlite"
    test_engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    Base.metadata.create_all(bind=test_engine)
    TestingSession = sessionmaker(
        bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )
    with TestingSession() as db:
        seed_baseline_catalog(db)

    def override_get_db():
        with TestingSession() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as client:
            yield client, TestingSession
    finally:
        app.dependency_overrides.pop(get_db, None)
        test_engine.dispose()


def _login(client: TestClient, email: str) -> tuple[dict[str, str], dict]:
    pw = get_settings().dev_seed_password
    res = client.post("/api/v1/auth/login", json={"email": email, "password": pw})
    assert res.status_code == 200, res.text
    body = res.json()
    return {"Authorization": f"Bearer {body['token']}"}, body["user"]


def test_catalog_public_etag_and_all_7_groups(nbs_env):
    client, _ = nbs_env
    res = client.get("/api/v1/newborn-screening/catalog")
    assert res.status_code == 200, res.text
    assert "public" in (res.headers.get("cache-control") or "")
    etag = res.headers.get("etag")
    assert etag and etag.startswith('W/"')

    body = res.json()
    assert body["groupCount"] == 7
    assert len(body["groups"]) == 7
    assert len(body["stoolSwatches"]) == 6
    assert len(body["jaundiceRedFlags"]) >= 5

    # Revalidation returns 304 cleanly
    reval = client.get("/api/v1/newborn-screening/catalog", headers={"If-None-Match": etag})
    assert reval.status_code == 304
    assert reval.content == b""

    # Provider matcher returns NABL labs, tertiary hospitals, and pediatric specialists
    prov = client.get("/api/v1/newborn-screening/providers?test_code=dbs_expanded_iem")
    assert prov.status_code == 200, prov.text
    pbody = prov.json()
    assert len(pbody["nbsLabs"]) >= 3
    assert any("LC-MS/MS" in lab["capabilities"] for lab in pbody["nbsLabs"])
    assert any(lab["supportsHomeDbs"] for lab in pbody["nbsLabs"])
    assert len(pbody["tertiaryHospitals"]) >= 1
    assert len(pbody["specialists"]) >= 1


def test_preterm_birth_clock_dual_alerts_emergency_g6pd_and_stool_card(nbs_env):
    client, SessionLocal = nbs_env
    headers, patient_user = _login(client, "eleanor.vance@mediconnect.demo")

    # Unauthenticated access rejected
    assert client.get("/api/v1/newborn-screening/profiles").status_code == 401

    # 1. Create preterm baby (32w, 1600g, breech) linked to Dr. Helena Carter (seeded doctor account)
    create_res = client.post(
        "/api/v1/newborn-screening/profiles",
        headers=headers,
        json={
            "babyName": "Baby Meera",
            "birthDatetime": "2026-12-12T08:00:00+00:00",
            "gestationalWeeks": 32.0,
            "birthWeightGrams": 1600,
            "riskFlags": ["breech"],
            "linkedPediatricianId": "doc_helena_carter",
        },
    )
    assert create_res.status_code == 201, create_res.text
    assert create_res.headers.get("cache-control") == "no-store"
    profile = create_res.json()
    profile_id = profile["id"]
    codes = {r["testCode"] for r in profile["records"]}
    assert {"rop_eye", "hypoglycemia_bg", "sepsis_panel", "dbs_core_ch_cah_g6pd", "cchd_pulse_ox"}.issubset(codes)
    assert "preterm" in profile["riskFlags"]
    assert "lbw" in profile["riskFlags"]

    # GET profiles strictly no-store
    list_res = client.get("/api/v1/newborn-screening/profiles", headers=headers)
    assert list_res.status_code == 200
    assert list_res.headers.get("cache-control") == "no-store"
    assert len(list_res.json()["profiles"]) == 1

    # 2. Submit TSH = 48 mU/L -> SCREEN_POSITIVE_PRIORITY + 48h deadline + Dual Alert + Pediatric Endocrinologist
    tsh_res = client.post(
        f"/api/v1/newborn-screening/profiles/{profile_id}/results",
        headers=headers,
        json={
            "testCode": "dbs_core_ch_cah_g6pd",
            "analyte": "tsh",
            "numericValue": 48,
            "collectedAgeHours": 54,
        },
    )
    assert tsh_res.status_code == 200, tsh_res.text
    assert tsh_res.headers.get("cache-control") == "no-store"
    tsh_body = tsh_res.json()
    tsh_rec = tsh_body["record"]
    assert tsh_rec["status"] == "SCREEN_POSITIVE_PRIORITY"
    assert tsh_rec["recommendedSpecialist"] == "Pediatric Endocrinologist"
    assert tsh_rec["followupDeadlineAt"] is not None
    assert tsh_rec["doctorAlerted"] is True
    assert "Preliminary screening flag — not a final diagnosis" in tsh_rec["disclaimer"]

    with SessionLocal() as db:
        parent_notifs = (
            db.query(Notification)
            .filter(Notification.user_id == patient_user["id"], Notification.category == "NEWBORN_SCREENING")
            .all()
        )
        doc_user = db.query(User).filter(User.linked_doctor_id == "doc_helena_carter").first()
        assert doc_user is not None
        doc_notifs = (
            db.query(Notification)
            .filter(Notification.user_id == doc_user.id, Notification.category == "NBS_PEDIATRICIAN_ALERT")
            .all()
        )
        assert len(parent_notifs) >= 1
        assert len(doc_notifs) >= 1

    # 3. CCHD SpO2 = 86% -> EMERGENCY_RED_FLAG
    cchd_res = client.post(
        f"/api/v1/newborn-screening/profiles/{profile_id}/results",
        headers=headers,
        json={"testCode": "cchd_pulse_ox", "numericValue": 86, "collectedAgeHours": 28},
    )
    assert cchd_res.status_code == 200
    assert cchd_res.json()["record"]["status"] == "EMERGENCY_RED_FLAG"

    # 4. Jaundice <24h -> EMERGENCY_RED_FLAG
    jaun_res = client.post(
        f"/api/v1/newborn-screening/profiles/{profile_id}/results",
        headers=headers,
        json={"testCode": "tsb_direct_bilirubin", "symptomFlags": ["jaundice_under_24h"], "collectedAgeHours": 12},
    )
    assert jaun_res.status_code == 200
    assert jaun_res.json()["record"]["status"] == "EMERGENCY_RED_FLAG"

    # 5. Early DBS (<24h) without high value -> BORDERLINE_REPEAT
    early_res = client.post(
        f"/api/v1/newborn-screening/profiles/{profile_id}/results",
        headers=headers,
        json={"testCode": "dbs_expanded_iem", "collectedAgeHours": 14},
    )
    assert early_res.status_code == 200
    assert early_res.json()["record"]["status"] == "BORDERLINE_REPEAT"
    assert "48–72h" in early_res.json()["record"]["flagReason"]

    # 6. G6PD low -> activates permanent g6pdAlertActive on baby profile
    g6pd_res = client.post(
        f"/api/v1/newborn-screening/profiles/{profile_id}/results",
        headers=headers,
        json={"testCode": "dbs_blood_immune", "analyte": "g6pd", "symptomFlags": ["g6pd_low"]},
    )
    assert g6pd_res.status_code == 200
    assert g6pd_res.json()["g6pdAlertActive"] is True

    # 7. Stool swatch #2 (pale cream) at Day 16 with jaundice -> biliary atresia risk
    stool_res = client.post(
        f"/api/v1/newborn-screening/profiles/{profile_id}/stool-checks",
        headers=headers,
        json={"swatchNumber": 2, "babyAgeDays": 16, "jaundicePresent": True, "darkUrine": True},
    )
    assert stool_res.status_code == 201, stool_res.text
    assert stool_res.headers.get("cache-control") == "no-store"
    sbody = stool_res.json()
    assert sbody["flaggedBiliaryAtresiaRisk"] is True
    assert sbody["recommendedSpecialist"] == "Pediatric Hepatologist"
    assert "Direct Bilirubin" in (sbody["confirmatoryTest"] or "")
    assert sbody["kasaiWindowRemainingDays"] == 44

    # 8. PATCH profile links/updates pediatrician & hospital (no-store)
    patch_res = client.patch(
        f"/api/v1/newborn-screening/profiles/{profile_id}",
        headers=headers,
        json={"linkedPediatricianId": "doc_helena_carter", "linkedHospitalId": "hosp_meadowbrook"},
    )
    assert patch_res.status_code == 200, patch_res.text
    assert patch_res.headers.get("cache-control") == "no-store"
    patched = patch_res.json()
    assert patched["linkedPediatricianId"] == "doc_helena_carter"
    assert patched["linkedHospitalId"] == "hosp_meadowbrook"

    # 9. SCID low TREC flag sets dynamic scidAlertActive on result & profile
    scid_res = client.post(
        f"/api/v1/newborn-screening/profiles/{profile_id}/results",
        headers=headers,
        json={"testCode": "dbs_blood_immune", "analyte": "scid", "symptomFlags": ["scid_low_trec"]},
    )
    assert scid_res.status_code == 200, scid_res.text
    assert scid_res.json()["scidAlertActive"] is True
    prof_after = client.get("/api/v1/newborn-screening/profiles", headers=headers).json()["profiles"][0]
    assert prof_after["scidAlertActive"] is True
    assert "BCG" in (prof_after["scidSafetyNote"] or "")

    # 10. Doctor alerts endpoint rejects PATIENT (403) and returns severity-sorted alerts for DOCTOR
    assert client.get("/api/v1/newborn-screening/doctor-alerts", headers=headers).status_code == 403

    doc_headers, _ = _login(client, "helena.carter@mediconnect.local")
    alerts_res = client.get("/api/v1/newborn-screening/doctor-alerts", headers=doc_headers)
    assert alerts_res.status_code == 200, alerts_res.text
    assert alerts_res.headers.get("cache-control") == "no-store"
    alerts = alerts_res.json()["alerts"]
    assert len(alerts) >= 4
    rank = {"EMERGENCY_RED_FLAG": 0, "SCREEN_POSITIVE_PRIORITY": 1, "BORDERLINE_REPEAT": 2}
    ranks = [rank[a["status"]] for a in alerts]
    assert ranks == sorted(ranks)
    assert alerts[0]["status"] == "EMERGENCY_RED_FLAG"
    assert alerts[0]["scidAlertActive"] is True
    assert any(a["alertType"] == "stool_check" for a in alerts)


def test_maternal_abo_rh_and_nicu_transfusion_initial_notes(nbs_env):
    client, _ = nbs_env
    headers, _ = _login(client, "eleanor.vance@mediconnect.demo")

    res = client.post(
        "/api/v1/newborn-screening/profiles",
        headers=headers,
        json={
            "babyName": "Baby Arjun",
            "birthDatetime": "2026-12-27T08:00:00+00:00",
            "gestationalWeeks": 38.0,
            "birthWeightGrams": 2950,
            "riskFlags": ["maternal_abo_rh_mismatch", "nicu_transfusion"],
        },
    )
    assert res.status_code == 201, res.text
    profile = res.json()
    assert "maternal_abo_rh_mismatch" in profile["riskFlags"]
    assert "nicu_transfusion" in profile["riskFlags"]

    recs = {r["testCode"]: r for r in profile["records"]}
    assert (
        recs["tsb_direct_bilirubin"]["resultSummary"]
        == "Mother Rh-/O mismatch noted — prioritize Cord Blood Direct Coombs Test (DCT) and early <24h bilirubin check."
    )
    assert (
        recs["dbs_blood_immune"]["resultSummary"]
        == "NICU transfusion noted — G6PD & Sickle Cell (HPLC) screens can be false-normal; schedule mandatory 90–120 day repeat."
    )
