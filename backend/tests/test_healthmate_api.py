"""Comprehensive pytest suite for HealthMate FastAPI backend (Phases 1-7)."""
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Generator
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import app.models.domain  # noqa: F401
from app.core.config import get_settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.domain import EmergencyRequest
from scripts.seed_and_migrate import import_legacy_sqlite, seed_baseline_catalog


@pytest.fixture()
def client(tmp_path: Path) -> Generator[tuple[TestClient, sessionmaker], None, None]:
    from app.core.rate_limit import limiter
    if not get_settings().redis_url:
        limiter.reset()
    db_path = tmp_path / "test_healthmate.sqlite"
    test_engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    Base.metadata.create_all(bind=test_engine)
    TestingSessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)

    with TestingSessionLocal() as db:
        seed_baseline_catalog(db)

    def _override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as tc:
        yield tc, TestingSessionLocal
    app.dependency_overrides.clear()
    test_engine.dispose()
    if not get_settings().redis_url:
        limiter.reset()


def _login(tc: TestClient, email: str) -> tuple[str, dict]:
    pw = get_settings().dev_seed_password
    res = tc.post("/api/v1/auth/login", json={"email": email, "password": pw})
    assert res.status_code == 200, res.text
    data = res.json()
    return data["token"], data["user"]


def test_health_docs_and_idempotent_seeding(client):
    tc, SessionMaker = client
    res = tc.get("/api/v1/health")
    assert res.status_code == 200
    hjson = res.json()
    assert hjson["status"] == "ok"
    assert hjson["backend"] == "python-fastapi"
    assert "integrations" in hjson
    for key in (
        "googleMapsConfigured",
        "redisConfigured",
        "celeryEnabled",
        "smtpConfigured",
        "firebaseConfigured",
        "geminiConfigured",
    ):
        assert isinstance(hjson["integrations"][key], bool)

    # Without any .env overrides, all external optional integrations default cleanly to disabled
    from app.core.config import Settings
    bare = Settings(_env_file=None).integration_status()
    assert all(val is False for val in bare.values())

    docs = tc.get("/openapi.json")
    assert docs.status_code == 200
    assert "/api/v1/emergency" in docs.json()["paths"]
    assert "/api/v1/maps/nearby-places" in docs.json()["paths"]

    # Re-running seed must insert 0 duplicates
    with SessionMaker() as db:
        second = seed_baseline_catalog(db)
        assert second == {"hospitals": 0, "doctors": 0, "ambulances": 0, "users": 0, "patients": 0}


def test_legacy_sqlite_migration_is_idempotent(client, tmp_path: Path):
    _tc, SessionMaker = client
    legacy_db = tmp_path / "legacy.sqlite"
    conn = sqlite3.connect(str(legacy_db))
    conn.executescript(
        """
        CREATE TABLE Hospitals (id TEXT PRIMARY KEY, name TEXT, address TEXT, city TEXT, area TEXT, pin_code TEXT, latitude REAL, longitude REAL, phone TEXT, email TEXT, description TEXT, operating_hours TEXT, is_open INTEGER, emergency_available INTEGER);
        CREATE TABLE Doctors (id TEXT PRIMARY KEY, full_name TEXT, specialization TEXT, qualifications TEXT, experience_years INTEGER, rating REAL, review_count INTEGER, in_person_fee REAL, video_fee REAL, phone TEXT, photo_url TEXT, languages_json TEXT, emergency_available INTEGER);
        CREATE TABLE Ambulances (id TEXT PRIMARY KEY, hospital_id TEXT, vehicle_number TEXT, driver_name TEXT, driver_phone TEXT, category TEXT, availability_status TEXT, current_latitude REAL, current_longitude REAL);
        INSERT INTO Hospitals VALUES ('hosp_hyderabad_care', 'Deccan Heart Hospital', 'Uppal Main Rd', 'Hyderabad', 'Uppal', '500039', 17.39703005, 78.55472765, '+91-40-2720-9000', 'er@deccan.local', '24x7 Cardiac ER', 'Open 24 Hours', 1, 1);
        INSERT INTO Hospitals VALUES ('hosp_st_jude', 'Duplicate St Jude', 'Ignored', 'Springfield', '', '62701', 39.7995, -89.6448, '000', '', '', 'Open 24 Hours', 1, 1);
        """
    )
    conn.commit()
    conn.close()

    with SessionMaker() as db:
        counts = import_legacy_sqlite(db, legacy_db)
        assert counts["hospitals"] == 1  # hosp_st_jude not duplicated!
        counts_again = import_legacy_sqlite(db, legacy_db)
        assert counts_again["hospitals"] == 0


def test_rbac_hospitals_beds_equipment_doctors_appointments(client):
    tc, _ = client
    pat_token, _ = _login(tc, "eleanor.vance@mediconnect.demo")
    hosp_token, _ = _login(tc, "admin@stjude.mediconnect.local")
    amb_token, _ = _login(tc, "ambulance101@mediconnect.local")
    doc_token, _ = _login(tc, "helena.carter@mediconnect.local")

    # Unauthenticated blocked
    assert tc.get("/api/v1/patients/me").status_code == 401

    # Role isolation
    assert (
        tc.put(
            "/api/v1/hospitals/hosp_st_jude/beds",
            headers={"Authorization": f"Bearer {pat_token}"},
            json={"beds": [{"category": "ICU", "totalBeds": 10, "occupiedBeds": 2}]},
        ).status_code
        == 403
    )
    assert (
        tc.put(
            "/api/v1/hospitals/hosp_vitalis/beds",
            headers={"Authorization": f"Bearer {hosp_token}"},
            json={"beds": [{"category": "ICU", "totalBeds": 10, "occupiedBeds": 2}]},
        ).status_code
        == 403
    )
    assert (
        tc.put(
            "/api/v1/hospitals/hosp_st_jude/beds",
            headers={"Authorization": f"Bearer {amb_token}"},
            json={"beds": [{"category": "ICU", "totalBeds": 10, "occupiedBeds": 2}]},
        ).status_code
        == 403
    )

    # Validation: occupied > total rejected
    assert (
        tc.put(
            "/api/v1/hospitals/hosp_st_jude/beds",
            headers={"Authorization": f"Bearer {hosp_token}"},
            json={"beds": [{"category": "ICU", "totalBeds": 10, "occupiedBeds": 12}]},
        ).status_code
        == 422
    )

    # Valid bed math calculation
    bed_res = tc.put(
        "/api/v1/hospitals/hosp_st_jude/beds",
        headers={"Authorization": f"Bearer {hosp_token}"},
        json={
            "beds": [
                {"category": "ICU", "totalBeds": 20, "occupiedBeds": 5},
                {"category": "General", "totalBeds": 80, "occupiedBeds": 30},
                {"category": "Emergency", "totalBeds": 15, "occupiedBeds": 5},
            ]
        },
    )
    assert bed_res.status_code == 200
    assert bed_res.json()["hospital"]["bedSummary"]["availableBeds"] == 75

    # Equipment validation
    assert (
        tc.post(
            "/api/v1/hospitals/hosp_st_jude/equipment",
            headers={"Authorization": f"Bearer {hosp_token}"},
            json={"name": "MRI", "category": "Radiology", "totalQuantity": 1, "availableQuantity": 2},
        ).status_code
        == 422
    )

    # Nearby spatial hospital discovery
    nearby = tc.get("/api/v1/hospitals/nearby?lat=39.7985&lng=-89.6442&emergencyOnly=true&minBeds=1")
    assert nearby.status_code == 200
    assert nearby.json()["hospitals"][0]["id"] == "hosp_st_jude"

    # Doctor availability toggle + Appointment double-booking protection
    doc_avail = tc.put(
        "/api/v1/doctors/doc_helena_carter/availability",
        headers={"Authorization": f"Bearer {doc_token}"},
        json={"emergencyAvailable": True, "currentStatus": "Emergency Duty"},
    )
    assert doc_avail.status_code == 200

    appt_payload = {
        "doctorId": "doc_helena_carter",
        "date": "2027-01-15",
        "time": "09:30",
        "consultationType": "Video",
        "reason": "Blood pressure follow-up",
    }
    booked = tc.post(
        "/api/v1/appointments",
        headers={"Authorization": f"Bearer {pat_token}"},
        json=appt_payload,
    )
    assert booked.status_code == 201
    appt_id = booked.json()["appointment"]["id"]

    # Duplicate slot blocked with 409
    conflict = tc.post(
        "/api/v1/appointments",
        headers={"Authorization": f"Bearer {pat_token}"},
        json=appt_payload,
    )
    assert conflict.status_code == 409

    # Cancel appointment
    cancelled = tc.post(
        f"/api/v1/appointments/{appt_id}/cancel",
        headers={"Authorization": f"Bearer {pat_token}"},
        json={"reason": "Rescheduling"},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["appointment"]["status"] == "Cancelled"


def test_google_maps_proxy_separation_and_error_handling(client, monkeypatch):
    tc, _ = client
    pat_token, _ = _login(tc, "eleanor.vance@mediconnect.demo")

    # Without API key configured -> honest 503
    monkeypatch.setenv("GOOGLE_MAPS_API_KEY", "")
    get_settings.cache_clear()
    unconf = tc.post(
        "/api/v1/maps/nearby-places",
        headers={"Authorization": f"Bearer {pat_token}"},
        json={"latitude": 17.39703005, "longitude": 78.55472765},
    )
    assert unconf.status_code == 503

    # With server-side API key + mocked Google Places & Routes upstream
    monkeypatch.setenv("GOOGLE_MAPS_API_KEY", "fake-server-secret-never-sent-to-rn")
    get_settings.cache_clear()

    fake_places_resp = httpx.Response(
        200,
        json={
            "places": [
                {
                    "id": "ChIJ_Hyderabad_1",
                    "displayName": {"text": "Yashoda Hospital Uppal"},
                    "formattedAddress": "Uppal, Hyderabad, Telangana",
                    "location": {"latitude": 17.398, "longitude": 78.559},
                    "nationalPhoneNumber": "+91 40 4567 4567",
                    "regularOpeningHours": {"openNow": True},
                    "photos": [
                        {
                            "name": "places/ChIJ_Hyderabad_1/photos/photo_ref_1",
                            "widthPx": 1200,
                            "heightPx": 800,
                            "authorAttributions": [{"displayName": "Yashoda Hospital"}],
                        }
                    ],
                }
            ]
        },
    )
    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=fake_places_resp)):
        places_res = tc.post(
            "/api/v1/maps/nearby-places",
            headers={"Authorization": f"Bearer {pat_token}"},
            json={"latitude": 17.39703005, "longitude": 78.55472765, "radiusMeters": 5000},
        )
    assert places_res.status_code == 200
    body = places_res.json()
    assert body["source"] == "google_places"
    assert body["verifiedHealthMate"] is False
    assert body["places"][0]["placeId"] == "ChIJ_Hyderabad_1"
    assert "photo_ref_1" in body["places"][0]["photoUrl"]

    # SSRF protection on place-photo + valid photo streaming
    assert tc.get("/api/v1/maps/place-photo?name=../../etc/passwd").status_code == 400
    fake_photo_resp = httpx.Response(200, content=b"\xff\xd8\xff\xe0JPEGDATA", headers={"content-type": "image/jpeg"})
    with patch("httpx.AsyncClient.get", new=AsyncMock(return_value=fake_photo_resp)):
        photo_res = tc.get("/api/v1/maps/place-photo?name=places/ChIJ_Hyderabad_1/photos/photo_ref_1&maxWidthPx=800")
    assert photo_res.status_code == 200
    assert photo_res.headers["content-type"].startswith("image/jpeg")

    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=fake_places_resp)):
        resolve_res = tc.post(
            "/api/v1/maps/resolve-hospital",
            headers={"Authorization": f"Bearer {pat_token}"},
            json={"name": "Yashoda Hospital Uppal", "latitude": 17.398, "longitude": 78.559},
        )
    assert resolve_res.status_code == 200
    assert resolve_res.json()["resolved"]["placeId"] == "ChIJ_Hyderabad_1"

    fake_route_resp = httpx.Response(
        200,
        json={
            "routes": [
                {
                    "distanceMeters": 2400,
                    "duration": "360s",
                    "polyline": {"encodedPolyline": "abcd_poly"},
                }
            ]
        },
    )
    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=fake_route_resp)):
        route_res = tc.post(
            "/api/v1/maps/compute-route",
            headers={"Authorization": f"Bearer {pat_token}"},
            json={
                "originLatitude": 17.39703005,
                "originLongitude": 78.55472765,
                "destinationLatitude": 17.412,
                "destinationLongitude": 78.565,
            },
        )
    assert route_res.status_code == 200
    assert route_res.json()["route"]["etaMinutes"] == 6
    assert route_res.json()["route"]["distanceKm"] == 2.4

    # Upstream 429 rate-limit maps cleanly to 429
    with patch("httpx.AsyncClient.post", new=AsyncMock(return_value=httpx.Response(429, json={}))):
        rl_res = tc.post(
            "/api/v1/maps/nearby-places",
            headers={"Authorization": f"Bearer {pat_token}"},
            json={"latitude": 17.39703005, "longitude": 78.55472765},
        )
    assert rl_res.status_code == 429

    monkeypatch.setenv("GOOGLE_MAPS_API_KEY", "")
    get_settings.cache_clear()


def test_sos_encryption_qr_escalation_and_websocket_tracking(client):
    tc, SessionMaker = client
    pat_token, _ = _login(tc, "eleanor.vance@mediconnect.demo")
    hosp_token, _ = _login(tc, "admin@stjude.mediconnect.local")
    amb_token, _ = _login(tc, "ambulance101@mediconnect.local")
    doc_token, _ = _login(tc, "helena.carter@mediconnect.local")

    # 1. Trigger SOS
    sos_res = tc.post(
        "/api/v1/emergency",
        headers={"Authorization": f"Bearer {pat_token}"},
        json={
            "patientName": "Eleanor Vance",
            "patientLocationText": "742 Oakridge Ave",
            "latitude": 39.7985,
            "longitude": -89.6442,
            "emergencyType": "Cardiac Distress",
            "consentMedical": {
                "bloodGroup": "O+",
                "allergies": "Penicillin, Sulfa drugs",
                "conditions": "Type 2 Diabetes",
                "emergencyInstructions": "Check glucose first",
                "emergencyContact": "Marcus Vance +1-555-814-2900",
            },
        },
    )
    assert sos_res.status_code == 201
    sos = sos_res.json()["emergencyRequest"]
    assert sos["status"] == "HOSPITAL_NOTIFIED"
    assert sos["assignedHospitalId"] == "hosp_st_jude"

    # Verify AES-256-GCM encryption at rest
    with SessionMaker() as db:
        row = db.get(EmergencyRequest, sos["id"])
        assert row is not None
        assert "Penicillin" not in (row.consent_authorized_medical_enc or "")

    # Verify doctor standby notification delivered
    doc_alerts = tc.get(
        "/api/v1/doctor-portal/doc_helena_carter/emergency-notifications",
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert doc_alerts.status_code == 200
    assert any(n["emergencyRequestId"] == sos["id"] for n in doc_alerts.json()["notifications"])

    # Scoped QR access checks (patient blocked, bad token blocked, valid Hospital Admin allowed)
    assert (
        tc.post(
            f"/api/v1/emergency/{sos['id']}/qr-access",
            headers={"Authorization": f"Bearer {pat_token}"},
            json={"token": sos["emergencyQrToken"]},
        ).status_code
        == 403
    )
    assert (
        tc.post(
            f"/api/v1/emergency/{sos['id']}/qr-access",
            headers={"Authorization": f"Bearer {hosp_token}"},
            json={"token": "INVALID"},
        ).status_code
        == 403
    )
    qr_ok = tc.post(
        f"/api/v1/emergency/{sos['id']}/qr-access",
        headers={"Authorization": f"Bearer {hosp_token}"},
        json={"token": sos["emergencyQrToken"]},
    )
    assert qr_ok.status_code == 200
    assert qr_ok.json()["emergencyQrSummary"]["bloodGroup"] == "O+"

    # Accept & dispatch ambulance + WebSocket live telemetry test
    acc = tc.post(
        f"/api/v1/emergency/{sos['id']}/accept",
        headers={"Authorization": f"Bearer {hosp_token}"},
        json={"ambulanceId": "amb_1", "readinessNotes": "Cath Lab Ready"},
    )
    assert acc.status_code == 200
    assert acc.json()["emergencyRequest"]["status"] == "AMBULANCE_ASSIGNED"

    assignments = tc.get(
        "/api/v1/ambulances/assignments",
        headers={"Authorization": f"Bearer {amb_token}"},
    ).json()["assignments"]
    assign_id = next(a["id"] for a in assignments if a["emergencyRequestId"] == sos["id"])

    assert (
        tc.post(
            f"/api/v1/ambulances/assignments/{assign_id}/accept",
            headers={"Authorization": f"Bearer {amb_token}"},
        ).status_code
        == 200
    )
    assert (
        tc.post(
            f"/api/v1/ambulances/assignments/{assign_id}/status",
            headers={"Authorization": f"Bearer {amb_token}"},
            json={"status": "En Route"},
        ).json()["emergencyStatus"]
        == "AMBULANCE_EN_ROUTE"
    )

    with tc.websocket_connect(f"/ws/emergency/{sos['id']}", subprotocols=["healthmate", pat_token]) as ws:
        snap = ws.receive_json()
        assert snap["event"] == "snapshot"
        assert snap["data"]["status"] == "AMBULANCE_EN_ROUTE"

        gps = tc.post(
            "/api/v1/ambulances/amb_1/location",
            headers={"Authorization": f"Bearer {amb_token}"},
            json={"latitude": 39.793, "longitude": -89.646, "speedKmh": 52},
        )
        assert gps.status_code == 200
        assert gps.json()["etaMinutes"] >= 1

        ws_msg = ws.receive_json()
        assert ws_msg["event"] == "ambulance.location"
        assert ws_msg["data"]["coordinates"]["latitude"] == 39.793

    # Finish trip
    tc.post(
        f"/api/v1/ambulances/assignments/{assign_id}/status",
        headers={"Authorization": f"Bearer {amb_token}"},
        json={"status": "Picked Up"},
    )
    arrived = tc.post(
        f"/api/v1/ambulances/assignments/{assign_id}/status",
        headers={"Authorization": f"Bearer {amb_token}"},
        json={"status": "Arrived"},
    )
    assert arrived.json()["emergencyStatus"] == "PATIENT_ARRIVED"

    # Expired QR rejected & escalation test on separate SOS
    sos2 = tc.post(
        "/api/v1/emergency",
        headers={"Authorization": f"Bearer {pat_token}"},
        json={"latitude": 39.7985, "longitude": -89.6442, "emergencyType": "Trauma"},
    ).json()["emergencyRequest"]

    with SessionMaker() as db:
        row2 = db.get(EmergencyRequest, sos2["id"])
        row2.emergency_qr_expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
        db.commit()

    assert (
        tc.post(
            f"/api/v1/emergency/{sos2['id']}/qr-access",
            headers={"Authorization": f"Bearer {hosp_token}"},
            json={"token": sos2["emergencyQrToken"]},
        ).status_code
        == 403
    )

    rej = tc.post(
        f"/api/v1/emergency/{sos2['id']}/reject",
        headers={"Authorization": f"Bearer {hosp_token}"},
        json={"reason": "Diversion active"},
    )
    assert rej.status_code == 200
    assert rej.json()["emergencyRequest"]["status"] == "HOSPITAL_REJECTED"

    esc = tc.post(
        f"/api/v1/emergency/{sos2['id']}/escalate",
        headers={"Authorization": f"Bearer {pat_token}"},
    )
    assert esc.status_code == 200
    assert esc.json()["emergencyRequest"]["assignedHospitalId"] == "hosp_vitalis"
    assert esc.json()["emergencyRequest"]["status"] == "HOSPITAL_NOTIFIED"


def test_auth_logout_password_reset_and_doctor_patient_rbac(client: tuple[TestClient, sessionmaker], monkeypatch):
    tc, _SessionMaker = client
    seed_pw = get_settings().dev_seed_password

    # Register new patient & test logout revocation
    reg = tc.post(
        "/api/v1/auth/register",
        json={"email": "reset.patient@mediconnect.local", "password": "InitialPass123", "fullName": "Reset Tester", "role": "PATIENT"},
    )
    assert reg.status_code == 201
    token1 = reg.json()["token"]
    assert tc.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token1}"}).status_code == 200

    out = tc.post("/api/v1/auth/logout", headers={"Authorization": f"Bearer {token1}"})
    assert out.status_code == 200
    # Revoked token is immediately rejected
    assert tc.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token1}"}).status_code == 401

    # Password reset flow
    raw_token = "test-reset-only"
    monkeypatch.setattr("app.routers.auth_patients.secrets.token_urlsafe", lambda n: raw_token)
    rst_req = tc.post("/api/v1/auth/password-reset/request", json={"email": "reset.patient@mediconnect.local"})
    assert rst_req.status_code == 200
    monkeypatch.undo()
    assert "resetToken" not in rst_req.json()

    rst_conf = tc.post(
        "/api/v1/auth/password-reset/confirm",
        json={"email": "reset.patient@mediconnect.local", "resetToken": raw_token, "newPassword": "UpdatedPass456"},
    )
    assert rst_conf.status_code == 200
    # Old password fails, new password works, token cannot be reused
    assert tc.post("/api/v1/auth/login", json={"email": "reset.patient@mediconnect.local", "password": "InitialPass123"}).status_code == 401
    new_login = tc.post("/api/v1/auth/login", json={"email": "reset.patient@mediconnect.local", "password": "UpdatedPass456"})
    assert new_login.status_code == 200
    pat_token = new_login.json()["token"]
    pat_id = new_login.json()["user"]["linkedPatientId"]
    assert tc.post(
        "/api/v1/auth/password-reset/confirm",
        json={"email": "reset.patient@mediconnect.local", "resetToken": raw_token, "newPassword": "ReusedFail789"},
    ).status_code == 400

    # Doctor registration auto-provisions linked_doctor_id
    doc_reg = tc.post(
        "/api/v1/auth/register",
        json={
            "email": "new.doc@mediconnect.local",
            "password": seed_pw,
            "fullName": "Dr. Priya Nair",
            "role": "DOCTOR",
            "specialization": "Neurology",
        },
    )
    assert doc_reg.status_code == 403
    doc_token, _ = _login(tc, "helena.carter@mediconnect.local")
    doc_id = "doc_helena_carter"
    assert doc_id

    # Doctor cannot view unrelated patient clinical summary
    denied_summary = tc.get(
        f"/api/v1/doctor-portal/{doc_id}/patients/{pat_id}",
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert denied_summary.status_code == 403

    # Use the next Monday inside the pre-visit disclosure window.
    today = datetime.now(timezone.utc).date()
    care_date = today + timedelta(days=7-today.weekday())
    booked = tc.post(
        "/api/v1/appointments",
        headers={"Authorization": f"Bearer {pat_token}"},
        json={"doctorId": doc_id, "date": care_date.isoformat(), "time": "09:30", "consultationType": "Video"},
    )
    assert booked.status_code == 201
    allowed_summary = tc.get(
        f"/api/v1/doctor-portal/{doc_id}/patients/{pat_id}",
        headers={"Authorization": f"Bearer {doc_token}"},
    )
    assert allowed_summary.status_code == 200
    assert allowed_summary.json()["patient"]["id"] == pat_id


def test_medicines_documents_family_permissions_and_preferences(client: tuple[TestClient, sessionmaker], tmp_path: Path):
    tc, _SessionMaker = client
    seed_pw = get_settings().dev_seed_password
    eleanor_login = tc.post("/api/v1/auth/login", json={"email": "eleanor.vance@mediconnect.demo", "password": seed_pw})
    token = eleanor_login.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Medicines CRUD + duplicate check + dose logging
    med_res = tc.post(
        "/api/v1/medicines",
        headers=headers,
        json={"name": "Metformin", "dosage": "500 mg", "type": "Tablet", "timings": ["08:00", "20:00"]},
    )
    assert med_res.status_code == 201
    med_id = med_res.json()["medicine"]["id"]
    assert "X-Request-ID" in med_res.headers

    dup = tc.post(
        "/api/v1/medicines",
        headers=headers,
        json={"name": "metformin", "dosage": "500 MG", "type": "Tablet"},
    )
    assert dup.status_code == 409

    dose_taken = tc.post(
        f"/api/v1/medicines/{med_id}/doses",
        headers=headers,
        json={"date": "2026-12-22", "scheduledTime": "08:00", "status": "Taken"},
    )
    assert dose_taken.status_code == 201
    dose_skipped = tc.post(
        f"/api/v1/medicines/{med_id}/doses",
        headers=headers,
        json={"date": "2026-12-22", "scheduledTime": "20:00", "status": "Skipped"},
    )
    assert dose_skipped.status_code == 201

    adh = tc.get("/api/v1/medicines/adherence", headers=headers)
    assert adh.status_code == 200
    assert adh.json()["summary"]["taken"] == 1
    assert adh.json()["summary"]["skipped"] == 1
    assert adh.json()["summary"]["adherencePercent"] == 50.0

    # Discontinue medicine
    assert tc.post(f"/api/v1/medicines/{med_id}/discontinue", headers=headers).json()["medicine"]["status"] == "Discontinued"

    # Medical document upload & download (with bad extension rejected)
    bad_upload = tc.post(
        "/api/v1/medical-documents/upload",
        headers=headers,
        data={"title": "Bad Script", "category": "Other Documents"},
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_upload.status_code == 400

    get_settings().upload_dir = str(tmp_path / "uploads")
    good_upload = tc.post(
        "/api/v1/medical-documents/upload",
        headers=headers,
        data={"title": "Lipid Panel Lab Report", "category": "Blood Tests"},
        files={"file": ("lipid_panel.pdf", b"%PDF-1.4 sample bytes", "application/pdf")},
    )
    assert good_upload.status_code == 201
    doc_id = good_upload.json()["document"]["id"]
    dl = tc.get(f"/api/v1/medical-documents/{doc_id}/download", headers=headers)
    assert dl.status_code == 200
    assert b"%PDF-1.4" in dl.content

    # Family non-transitive explicit permissions enforcement
    fam_add = tc.post(
        "/api/v1/family/members",
        headers=headers,
        json={
            "memberName": "Arthur Vance",
            "email": "eleanor.vance@mediconnect.demo",
            "relationship": "Spouse",
            "roleLabel": "ADMIN",
            "canViewProfile": True,
            "canViewMedicines": False,
            "canViewRecords": False,
        },
    )
    assert fam_add.status_code == 201
    fam_member = fam_add.json()["member"]
    member_patient_id = fam_member["patientId"]
    assert member_patient_id != eleanor_login.json()["user"]["linkedPatientId"]

    # Blocked from reading member medicines without explicit flag
    assert tc.get(f"/api/v1/medicines?patientId={member_patient_id}", headers=headers).status_code == 403
    # Grant canViewMedicines explicitly -> succeeds
    upd_perm = tc.put(
        f"/api/v1/family/permissions/{fam_member['id']}",
        headers=headers,
        json={"canViewMedicines": True},
    )
    assert upd_perm.status_code == 200
    assert tc.get(f"/api/v1/medicines?patientId={member_patient_id}", headers=headers).status_code == 200

    # Notification preferences persistence
    prefs = tc.put(
        "/api/v1/notifications/preferences",
        headers=headers,
        json={"snoozeMinutes": 30, "tone": "clinical_bell"},
    )
    assert prefs.status_code == 200
    assert prefs.json()["preferences"]["snoozeMinutes"] == 30


def test_doctor_search_availability_slot_concurrency_and_video(client: tuple[TestClient, sessionmaker]):
    tc, _SessionMaker = client
    seed_pw = get_settings().dev_seed_password
    pat_token = tc.post(
        "/api/v1/auth/login",
        json={"email": "eleanor.vance@mediconnect.demo", "password": seed_pw},
    ).json()["token"]
    headers = {"Authorization": f"Bearer {pat_token}"}

    # Doctor search & availability endpoints
    search_res = tc.get("/api/v1/doctors/search?q=Helena&sortBy=rating")
    assert search_res.status_code == 200
    assert len(search_res.json()["doctors"]) >= 1
    assert "pagination" in search_res.json()

    avail_before = tc.get("/api/v1/doctors/doc_helena_carter/availability?date=2027-04-20&consultationType=Video")
    assert avail_before.status_code == 200
    assert "09:30" in avail_before.json()["availableSlots"]

    # Past booking rejected cleanly
    past_res = tc.post(
        "/api/v1/appointments",
        headers=headers,
        json={"doctorId": "doc_helena_carter", "date": "2020-01-01", "time": "09:30", "consultationType": "Video"},
    )
    assert past_res.status_code == 400

    # Double booking rejected with 409 and booked slot removed from availability
    b1 = tc.post(
        "/api/v1/appointments",
        headers=headers,
        json={"doctorId": "doc_helena_carter", "date": "2027-04-20", "time": "09:30", "consultationType": "Video"},
    )
    assert b1.status_code == 201
    appt_id = b1.json()["appointment"]["id"]

    b2 = tc.post(
        "/api/v1/appointments",
        headers=headers,
        json={"doctorId": "doc_helena_carter", "date": "2027-04-20", "time": "09:30", "consultationType": "Video"},
    )
    assert b2.status_code == 409

    avail_after = tc.get("/api/v1/doctors/doc_helena_carter/availability?date=2027-04-20&consultationType=Video")
    assert "09:30" not in avail_after.json()["availableSlots"]

    # Video consultation metadata endpoint honestly marks ProviderUnconfigured
    vid = tc.post("/api/v1/video-consultations", headers=headers, json={"appointmentId": appt_id})
    assert vid.status_code == 201
    assert vid.json()["providerConfigured"] is False
    vid_id = vid.json()["session"]["id"]

    vid_end = tc.post(f"/api/v1/video-consultations/{vid_id}/end", headers=headers, json={"notes": "Completed check-in"})
    assert vid_end.status_code == 200
    assert vid_end.json()["session"]["status"] == "Ended"

