"""Automated security regression suite covering Fixes 1-6 (zero regressions)."""
import time
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.core.security import decrypt_bytes, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.main import settings as main_settings
from app.models.domain import Appointment, AuditLog, Doctor, MedicalDocument, Patient, User
from app.routers import patient_family as pf_router
from scripts.seed_and_migrate import seed_baseline_catalog


@pytest.fixture()
def sec_client(tmp_path: Path) -> Generator[tuple[TestClient, sessionmaker, Path], None, None]:
    db_path = tmp_path / "test_security_hardening.sqlite"
    upload_dir = tmp_path / "sec_uploads"
    prev_pf_upload = pf_router.settings.upload_dir
    pf_router.settings.upload_dir = str(upload_dir)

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
        # Ensure a second unrelated hospital admin & doctor appointment for isolation tests
        pw_hash = hash_password(get_settings().dev_seed_password)
        if not db.get(User, "usr_hosp_vitalis_sec"):
            db.add(
                User(
                    id="usr_hosp_vitalis_sec",
                    email="sec.vitalis@mediconnect.local",
                    password_hash=pw_hash,
                    role="HOSPITAL_ADMIN",
                    full_name="Vitalis Admin",
                    linked_hospital_id="hosp_vitalis",
                    active=True,
                )
            )
        if not db.get(Appointment, "appt_ws_sec_1"):
            pat = db.query(Patient).filter(Patient.id == "patient_primary").first()
            doc = db.query(Doctor).filter(Doctor.id == "doc_helena_carter").first()
            if pat and doc:
                db.add(
                    Appointment(
                        id="appt_ws_sec_1",
                        booking_code="MC-SEC-01",
                        patient_id=pat.id,
                        patient_name=pat.full_name,
                        doctor_id=doc.id,
                        appointment_date="2027-06-15",
                        appointment_time="10:00",
                        consultation_type="Video",
                        status="Upcoming",
                    )
                )
        db.commit()

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    limiter.reset()
    try:
        with TestClient(app) as tc:
            yield tc, TestingSession, upload_dir
    finally:
        app.dependency_overrides.clear()
        limiter.reset()
        pf_router.settings.upload_dir = prev_pf_upload
        test_engine.dispose()


def _login(tc: TestClient, email: str, password: str | None = None) -> tuple[str, dict]:
    pw = password or get_settings().dev_seed_password
    res = tc.post("/api/v1/auth/login", json={"email": email, "password": pw})
    assert res.status_code == 200, res.text
    data = res.json()
    return data["token"], data["user"]


def test_fix1_emergency_qr_requires_constant_time_token_and_assignment(sec_client):
    tc, SessionMaker, _ = sec_client
    pat_token, _ = _login(tc, "eleanor.vance@mediconnect.demo")
    stjude_token, _ = _login(tc, "admin@stjude.mediconnect.local")
    vitalis_token, _ = _login(tc, "sec.vitalis@mediconnect.local")

    sos_res = tc.post(
        "/api/v1/emergency",
        headers={"Authorization": f"Bearer {pat_token}"},
        json={
            "patientName": "Eleanor Vance",
            "patientLocationText": "742 Oakridge Ave",
            "latitude": 39.7985,
            "longitude": -89.6442,
            "emergencyType": "Cardiac Distress",
            "consentMedical": {"bloodGroup": "O+", "allergies": "Penicillin"},
        },
    )
    assert sos_res.status_code == 201
    sos = sos_res.json()["emergencyRequest"]
    assert sos["assignedHospitalId"] == "hosp_st_jude"
    qr_token = sos["emergencyQrToken"]

    # Missing / empty / whitespace token rejected (403)
    for bad_payload in ({}, {"token": ""}, {"token": "   "}):
        res = tc.post(
            f"/api/v1/emergency/{sos['id']}/qr-access",
            headers={"Authorization": f"Bearer {stjude_token}"},
            json=bad_payload,
        )
        assert res.status_code == 403, f"Expected 403 for {bad_payload}, got {res.status_code}"

    # Wrong token rejected (403)
    assert (
        tc.post(
            f"/api/v1/emergency/{sos['id']}/qr-access",
            headers={"Authorization": f"Bearer {stjude_token}"},
            json={"token": "WRONG-QR-TOKEN"},
        ).status_code
        == 403
    )

    # Unrelated hospital admin rejected even with VALID token (403)
    assert (
        tc.post(
            f"/api/v1/emergency/{sos['id']}/qr-access",
            headers={"Authorization": f"Bearer {vitalis_token}"},
            json={"token": qr_token},
        ).status_code
        == 403
    )

    # Assigned hospital admin with valid token succeeds (200) and audit log omits raw token
    ok = tc.post(
        f"/api/v1/emergency/{sos['id']}/qr-access",
        headers={"Authorization": f"Bearer {stjude_token}"},
        json={"token": qr_token},
    )
    assert ok.status_code == 200
    assert ok.json()["emergencyQrSummary"]["bloodGroup"] == "O+"

    with SessionMaker() as db:
        audit = (
            db.query(AuditLog)
            .filter(
                AuditLog.entity_id == sos["id"],
                AuditLog.action == "QR_EMERGENCY_ACCESSED",
            )
            .order_by(AuditLog.created_at.desc())
            .first()
        )
        assert audit is not None
        assert audit.details == {"tokenVerified": True}
        assert qr_token not in str(audit.details)


def test_fix2_family_member_blocks_arbitrary_caregiver_user_id(sec_client):
    tc, _, _ = sec_client
    pat_token, pat_user = _login(tc, "eleanor.vance@mediconnect.demo")
    headers = {"Authorization": f"Bearer {pat_token}"}

    denied = tc.post(
        "/api/v1/family/members",
        headers=headers,
        json={
            "memberName": "Target Victim",
            "relationship": "Parent",
            "caregiverUserId": "usr_hosp_vitalis_sec",
        },
    )
    assert denied.status_code == 403

    allowed = tc.post(
        "/api/v1/family/members",
        headers=headers,
        json={"memberName": "Marcus Vance", "relationship": "Spouse"},
    )
    assert allowed.status_code == 201
    assert allowed.json()["member"]["caregiverUserId"] == pat_user["id"]


def test_fix3_password_reset_invalidates_prior_jwt_and_enforces_72_bytes(sec_client, monkeypatch):
    tc, _, _ = sec_client
    email = "sec.reset@mediconnect.local"
    reg = tc.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "OldPassword123!", "fullName": "Sec Reset", "role": "PATIENT"},
    )
    assert reg.status_code == 201
    old_token = reg.json()["token"]
    assert tc.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 200

    # Advance past the issued-at integer second so password_changed_at > old_token.iat
    time.sleep(1.1)

    raw_reset = "sec-hardening-reset-token"
    monkeypatch.setattr("app.routers.auth_patients.secrets.token_urlsafe", lambda _n: raw_reset)
    req_res = tc.post("/api/v1/auth/password-reset/request", json={"email": email})
    assert req_res.status_code == 200
    monkeypatch.undo()

    # Over-72-byte password rejected with 422
    over72 = tc.post(
        "/api/v1/auth/password-reset/confirm",
        json={"email": email, "resetToken": raw_reset, "newPassword": "a" * 73},
    )
    assert over72.status_code == 422

    # Valid reset completes and invalidates prior JWT
    conf = tc.post(
        "/api/v1/auth/password-reset/confirm",
        json={"email": email, "resetToken": raw_reset, "newPassword": "NewPassword456!"},
    )
    assert conf.status_code == 200

    stale = tc.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {old_token}"})
    assert stale.status_code == 401
    assert "password change" in stale.json()["detail"].lower()

    fresh_token, _ = _login(tc, email, "NewPassword456!")
    assert tc.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {fresh_token}"}).status_code == 200


def test_fix4_magic_byte_validation_encrypted_storage_and_safe_download(sec_client):
    tc, SessionMaker, upload_dir = sec_client
    pat_token, _ = _login(tc, "eleanor.vance@mediconnect.demo")
    headers = {"Authorization": f"Bearer {pat_token}"}

    # Spoofed files rejected with 400
    for filename, body, mime in (
        ("spoofed.pdf", b"not actually a pdf file", "application/pdf"),
        ("spoofed.png", b"GIF89a fake png", "image/png"),
        ("spoofed.jpg", b"%PDF-1.4 fake jpeg", "image/jpeg"),
        ("spoofed.webp", b"RIFF1234NOTW", "image/webp"),
        ("spoofed.txt", b"hello\x00binary", "text/plain"),
    ):
        bad = tc.post(
            "/api/v1/medical-documents/upload",
            headers=headers,
            data={"title": "Spoof Test", "category": "Other Documents"},
            files={"file": (filename, body, mime)},
        )
        assert bad.status_code == 400, f"Expected 400 for {filename}, got {bad.status_code}"

    # Valid PDF stored encrypted-at-rest and decrypted cleanly on download with safe headers
    plaintext = b"%PDF-1.4\nSecret patient lab report marker XYZ-991\n%%EOF"
    ok = tc.post(
        "/api/v1/medical-documents/upload",
        headers=headers,
        data={"title": "Lab PDF", "category": "Lab Report"},
        files={"file": ('lab "evil".pdf', plaintext, "application/pdf")},
    )
    assert ok.status_code == 201
    doc_id = ok.json()["document"]["id"]

    with SessionMaker() as db:
        row = db.get(MedicalDocument, doc_id)
        assert row is not None
        disk_path = upload_dir / row.storage_key
        raw_disk = disk_path.read_bytes()
        assert raw_disk.startswith(b"HM1\x00")
        assert b"XYZ-991" not in raw_disk
        assert b"%PDF-1.4" not in raw_disk

    dl = tc.get(f"/api/v1/medical-documents/{doc_id}/download", headers=headers)
    assert dl.status_code == 200
    assert dl.content == plaintext
    assert dl.headers.get("x-content-type-options") == "nosniff"
    assert dl.headers.get("cache-control") == "no-store"
    cd = dl.headers.get("content-disposition", "")
    assert cd.startswith("attachment; filename=")
    assert '"' not in cd.split('filename="', 1)[1].rstrip('"')

    # Legacy plaintext fallback remains readable
    legacy = b"%PDF-1.4 legacy-unencrypted"
    assert decrypt_bytes(legacy) == legacy


def test_fix5_security_headers_and_hsts_in_production(sec_client, monkeypatch):
    tc, _, _ = sec_client
    res = tc.get("/api/v1/health")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "no-referrer"
    assert res.headers.get("permissions-policy") == "camera=(), microphone=(), geolocation=()"

    monkeypatch.setattr(main_settings, "environment", "production")
    prod_res = tc.get("/api/v1/health")
    assert prod_res.headers.get("strict-transport-security") == "max-age=31536000; includeSubDomains"


def test_fix6_websocket_oversized_frame_and_rate_guard(sec_client):
    tc, _, _ = sec_client
    pat_token, _ = _login(tc, "eleanor.vance@mediconnect.demo")

    # Oversized (> 64 KB) frame closes connection with WS 1009
    with tc.websocket_connect("/ws/consultations/appt_ws_sec_1", subprotocols=["healthmate", pat_token]) as ws:
        initial = ws.receive_json()
        assert initial["event"] == "room.state"
        ws.send_text("x" * 65537)
        with pytest.raises(WebSocketDisconnect) as exc_info:
            ws.receive_text()
        assert exc_info.value.code == 1009

    # Bursting > 60 frames in < 10s returns chat.error rate-limit message
    with tc.websocket_connect("/ws/consultations/appt_ws_sec_1", subprotocols=["healthmate", pat_token]) as ws:
        assert ws.receive_json()["event"] == "room.state"
        saw_rate_error = False
        for _ in range(62):
            ws.send_text("ping")
            reply = ws.receive_json()
            if reply.get("event") == "chat.error" and "Rate limit exceeded" in str(reply.get("data", {})):
                saw_rate_error = True
                break
        assert saw_rate_error is True
