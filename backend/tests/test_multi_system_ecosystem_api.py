"""Automated test suite for the 8-System Medical Care Ecosystem & Care Mapper."""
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
from app.models.domain import Appointment, Hospital, Patient
from app.services.emergency_service import find_candidate_emergency_hospitals
from scripts.seed_and_migrate import seed_baseline_catalog


@pytest.fixture()
def ms_client(tmp_path: Path) -> Generator[tuple[TestClient, sessionmaker], None, None]:
    db_path = tmp_path / "test_multi_system.sqlite"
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


def _login(client: TestClient, email: str, password: str | None = None) -> dict:
    pw = password or get_settings().dev_seed_password
    res = client.post("/api/v1/auth/login", json={"email": email, "password": pw})
    assert res.status_code == 200, res.text
    return res.json()


def test_list_medical_systems_and_detail(ms_client):
    client, _ = ms_client
    res = client.get("/api/v1/medical-systems")
    assert res.status_code == 200, res.text
    systems = res.json()["systems"]
    assert len(systems) == 8
    keys = [s["key"] for s in systems]
    assert keys == [
        "allopathy",
        "ayurveda",
        "homeopathy",
        "unani",
        "siddha",
        "naturopathy",
        "dental",
        "physiotherapy",
    ]
    total_roles = sum(len(s["roles"]) for s in systems)
    assert total_roles == 34

    by_key = {s["key"]: s for s in systems}
    assert "NMC" in by_key["allopathy"]["councilName"]
    assert "NCISM" in by_key["ayurveda"]["councilName"]
    assert "NCH" in by_key["homeopathy"]["councilName"]
    assert "NCISM" in by_key["unani"]["councilName"]
    assert "NCISM" in by_key["siddha"]["councilName"]
    assert "DCI" in by_key["dental"]["councilName"]
    assert "NCAHP" in by_key["physiotherapy"]["councilName"]
    assert by_key["allopathy"]["emergencyCapable"] is True
    for non_allo in ["ayurveda", "homeopathy", "unani", "siddha", "naturopathy", "dental", "physiotherapy"]:
        assert by_key[non_allo]["emergencyCapable"] is False
        assert by_key[non_allo]["doctorCount"] >= 1
        assert by_key[non_allo]["hospitalCount"] >= 1

    detail = client.get("/api/v1/medical-systems/ayurveda?lat=17.4156&lng=78.4090")
    assert detail.status_code == 200, detail.text
    d_body = detail.json()
    assert d_body["system"]["key"] == "ayurveda"
    assert len(d_body["doctors"]) >= 3
    assert len(d_body["hospitals"]) >= 1
    assert all(d["medicalSystemKey"] == "ayurveda" for d in d_body["doctors"])


def test_care_directory_panchakarma_and_filtering(ms_client):
    client, _ = ms_client
    res = client.get("/api/v1/search/care-directory?q=panchakarma&lat=17.4156&lng=78.4090")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["emergencyAlert"]["triggered"] is False
    assert any(s["key"] == "ayurveda" for s in body["matchedSystems"])
    assert any(d["id"] == "doc_ayu_padmavathi" for d in body["doctors"])
    assert any("ayurveda" in h["supportedSystems"] for h in body["nearestHospitals"])

    hom = client.get("/api/v1/search/care-directory?system=homeopathy&available_today=true")
    assert hom.status_code == 200, hom.text
    hom_docs = hom.json()["doctors"]
    assert len(hom_docs) >= 2
    assert all(d["medicalSystemKey"] == "homeopathy" for d in hom_docs)

    dental_full = client.get("/api/v1/search/care-directory?system=dental&role=dental_endodontist")
    dental_short = client.get("/api/v1/search/care-directory?system=dental&role=endodontist")
    assert dental_full.status_code == 200 and dental_short.status_code == 200
    assert [d["id"] for d in dental_full.json()["doctors"]] == ["doc_den_arjun"]
    assert [d["id"] for d in dental_short.json()["doctors"]] == ["doc_den_arjun"]


def test_care_directory_emergency_red_flag_intercept(ms_client):
    client, _ = ms_client
    res = client.get("/api/v1/search/care-directory?q=chest+pain&lat=17.4156&lng=78.4090")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["emergencyAlert"]["triggered"] is True
    assert body["emergencyAlert"]["recommendedAction"] == "EmergencySos"
    assert len(body["nearestHospitals"]) >= 1
    for h in body["nearestHospitals"]:
        assert h["emergencyAvailable"] is True
        assert "allopathy" in h["supportedSystems"]


def test_optional_filters_on_doctors_and_hospitals(ms_client):
    client, _ = ms_client
    d_res = client.get("/api/v1/doctors?medical_system=dental&role_key=dental_endodontist")
    assert d_res.status_code == 200, d_res.text
    docs = d_res.json()["doctors"]
    assert [d["id"] for d in docs] == ["doc_den_arjun"]

    h_res = client.get("/api/v1/hospitals?medical_system=unani")
    assert h_res.status_code == 200, h_res.text
    hosps = h_res.json()["hospitals"]
    assert len(hosps) >= 1
    assert all("unani" in h["supportedSystems"] for h in hosps)


def test_multi_system_doctor_logins_and_strict_rbac_isolation(ms_client):
    client, SessionLocal = ms_client
    ayu_auth = _login(client, "raghavendra.ayurveda@healthmate.demo")
    hom_auth = _login(client, "kavya.homeopathy@healthmate.demo")
    den_auth = _login(client, "arjun.dental@healthmate.demo")

    assert ayu_auth["user"]["role"] == "DOCTOR"
    assert ayu_auth["user"]["linkedDoctorId"] == "doc_ayu_raghavendra"
    assert hom_auth["user"]["role"] == "DOCTOR"
    assert hom_auth["user"]["linkedDoctorId"] == "doc_hom_kavya"
    assert den_auth["user"]["role"] == "DOCTOR"
    assert den_auth["user"]["linkedDoctorId"] == "doc_den_arjun"

    # Seed one appointment belonging to the Ayurveda doctor
    with SessionLocal() as db:
        pat = db.query(Patient).filter(Patient.id == "patient_primary").first()
        assert pat is not None
        db.add(
            Appointment(
                id="appt_ms_ayu_1",
                booking_code="MC-MS-AYU-01",
                patient_id=pat.id,
                patient_name=pat.full_name,
                doctor_id="doc_ayu_raghavendra",
                hospital_id="hosp_ayurveda_siddha_banjara",
                consultation_type="In-Person",
                appointment_date="2026-12-28",
                appointment_time="10:30",
                reason="Digestive wellness review",
                status="Upcoming",
                fee=600.0,
                payment_status="Paid",
            )
        )
        db.commit()

    ayu_headers = {"Authorization": f"Bearer {ayu_auth['token']}"}
    hom_headers = {"Authorization": f"Bearer {hom_auth['token']}"}
    den_headers = {"Authorization": f"Bearer {den_auth['token']}"}

    own = client.get("/api/v1/doctor-portal/doc_ayu_raghavendra/appointments", headers=ayu_headers)
    assert own.status_code == 200, own.text
    assert any(a["id"] == "appt_ms_ayu_1" for a in own.json()["appointments"])

    # Cross-doctor access MUST fail with 403 Forbidden
    cross_hom = client.get("/api/v1/doctor-portal/doc_ayu_raghavendra/appointments", headers=hom_headers)
    assert cross_hom.status_code == 403, cross_hom.text
    cross_den = client.get("/api/v1/doctor-portal/doc_ayu_raghavendra/appointments", headers=den_headers)
    assert cross_den.status_code == 403, cross_den.text


def test_emergency_sos_routes_exclusively_to_allopathy_facilities(ms_client):
    _, SessionLocal = ms_client
    with SessionLocal() as db:
        # Even if a non-Allopathy facility were mistakenly flagged emergency_available=True,
        # emergency_service must exclude it when supported_systems_json lacks "allopathy".
        ayu_hosp = db.get(Hospital, "hosp_ayurveda_siddha_banjara")
        assert ayu_hosp is not None
        ayu_hosp.emergency_available = True
        db.commit()

        candidates = find_candidate_emergency_hospitals(
            db,
            latitude=17.4123,
            longitude=78.4384,
        )
        assert len(candidates) >= 1
        candidate_ids = {h.id for h, _dist in candidates}
        assert "hosp_ayurveda_siddha_banjara" not in candidate_ids
        assert "hosp_prana_homeopathy_jubilee" not in candidate_ids
        assert "hosp_nizam_unani_abids" not in candidate_ids
        assert "hosp_apollo_jubilee_integrated" in candidate_ids
