"""Pass 3 comprehensive tests: migrations, real JWT auth E2E, push worker, bridge, concurrency, redaction & ops."""

import base64
import hashlib
import hmac
import json
import logging
import subprocess
import sys
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker

from app.core.config import BASE_DIR, get_settings
from app.core.security import create_access_token, encrypt_sensitive_json
from app.db.base import Base
from app.db.session import get_db
from app.main import _redact_path, app
from app.models.domain import (
    AmbulanceAssignment,
    EmergencyRequest,
    Hospital,
    HospitalFacility,
    RevokedToken,
    User,
)
from app.models.lifeline import (
    Access,
    BridgeRequest,
    Case,
    Donor,
    Hold,
    Invite,
    Lot,
    WorkerState,
)
from app.models.pharmacy import PharmacyPartner
from app.services.lifeline import utc
from app.services.lifeline_bridge import (
    HttpBridgeProvider,
    apply_bridge_webhook_status,
    is_bridge_url_valid,
    request_masked_call,
    verify_bridge_webhook_signature,
)
from app.services.lifeline_ops import (
    WORKER_NAME,
    recover_stuck_worker_state,
    requeue_exhausted_invites,
    run_preflight,
)
from app.services.lifeline_push import check_receipts, deliver_batch
from app.tasks.lifeline import acquire_worker_lease, release_worker_lease, run_worker_cycle
from scripts.lifeline_synthetic import (
    assert_disposable_target,
    cleanup_synthetic_fixture,
    setup_synthetic_fixture,
)


def _run_alembic(db_url: str, *args: str) -> subprocess.CompletedProcess[str]:
    env = {
        **__import__("os").environ,
        "DATABASE_URL": db_url,
        "ENVIRONMENT": "development",
    }
    return subprocess.run(
        [sys.executable, "-m", "alembic", *args],
        cwd=str(BASE_DIR),
        env=env,
        capture_output=True,
        text=True,
        check=True,
    )


def _make_clock(start: datetime):
    box = {"t": start}

    def _now():
        return box["t"]

    def _advance(seconds: int):
        box["t"] = box["t"] + timedelta(seconds=seconds)

    return _now, _advance


@pytest.fixture
def isolated_env(tmp_path):
    db_url = f"sqlite:///{tmp_path}/pass3.db"
    engine = create_engine(db_url, connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, autoflush=False)

    def _get_db():
        with factory() as db:
            yield db

    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides.pop(
        __import__("app.core.dependencies", fromlist=["get_current_user"]).get_current_user,
        None,
    )
    with TestClient(app) as client:
        yield client, factory, db_url, engine

    app.dependency_overrides.clear()
    engine.dispose()


def _login_header(client: TestClient, email: str, password: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_alembic_roundtrip_and_populated_0016_to_0017(tmp_path):
    db_url = f"sqlite:///{tmp_path}/mig.db"
    # Fresh base -> head -> downgrade strictly to 0016 shape (since 0014 reflects current ORM metadata)
    _run_alembic(db_url, "upgrade", "head")
    _run_alembic(db_url, "downgrade", "0016_lifeline_pass1")

    engine = create_engine(db_url, connect_args={"check_same_thread": False})
    with engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO users (id, email, password_hash, role, full_name, active, created_at, updated_at) "
                "VALUES ('u_mig', 'mig@example.invalid', 'hash', 'PATIENT', 'Mig User', 1, '2026-01-01', '2026-01-01')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO patients (id, user_id, full_name, blood_group, qr_consent_granted, qr_include_allergies, "
                "qr_include_emergency_contact, qr_include_instructions, qr_include_blood, created_at, updated_at) "
                "VALUES ('p_mig', 'u_mig', 'Mig Pat', 'O+', 1, 1, 1, 1, 1, '2026-01-01', '2026-01-01')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO medicines (id, patient_id, name, category, dosage, medicine_type, frequency, "
                "scheduled_timings, food_instruction, status, created_at, updated_at) "
                "VALUES ('m_mig', 'p_mig', 'Aspirin', 'General', '75mg', 'Tablet', 'Once daily', "
                "'[\"08:00\"]', 'After food', 'Active', '2026-01-01', '2026-01-01')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO hospitals (id, name, address, city, latitude, longitude, phone, operating_hours, is_open, "
                "emergency_available, verified_badge, facility_type, created_at, updated_at) "
                "VALUES ('h_mig', 'Mig Bank', 'Addr', 'City', 17.0, 78.0, '000', '24h', 1, 1, 1, 'Hospital', '2026-01-01', '2026-01-01')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO lifeline_staff (user_id, bank) VALUES ('u_mig', 'h_mig')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO lifeline_donors (user_id, \"group\", active, refreshed) "
                "VALUES ('u_mig', 'O+', 1, '2026-01-01 00:00:00')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO lifeline_cases (id, owner, bank, \"group\", product, units, filled, critical, ward, state, "
                "ring, opened, nonce) VALUES ('c_mig', 'u_mig', 'h_mig', 'O+', 'PRBC', 1, 0, 0, 'W1', 'VERIFIED', 10, '2026-01-01 00:00:00', 'nonce_mig_1')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO lifeline_invites (id, case_id, donor, distance, state) "
                "VALUES ('i_mig', 'c_mig', 'u_mig', 1.2, 'OFFERED')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO pharmacy_partners (id, name, license_number, area, city, distance_km, eta_minutes, rating, is_24x7, delivery_fee_inr, phone, is_active) "
                "VALUES ('rx_mig', 'Mig Rx', 'L1', 'A', 'City', 1.0, 20, 4.5, 1, 0.0, '000', 1)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO lifeline_lots (id, pharmacy, name, salt, strength, batch, expiry, count, blocked, version, observed) "
                "VALUES ('l_mig', 'rx_mig', 'Drug', 'Salt', '5mg', 'B1', '2099-01-01', 3, 0, 1, '2026-01-01 00:00:00')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO lifeline_holds (id, owner, lot, units, expires, state, nonce) "
                "VALUES ('hd_mig', 'u_mig', 'l_mig', 1, '2099-01-01 00:00:00', 'HELD', 'hold_mig_1')"
            )
        )

    # Upgrade populated 0016 -> 0017
    _run_alembic(db_url, "upgrade", "0017_lifeline_pass3_ops")
    insp = inspect(engine)
    assert "lifeline_worker_state" in insp.get_table_names()
    assert "lifeline_bridge_requests" in insp.get_table_names()
    inv_cols = {c["name"] for c in insp.get_columns("lifeline_invites")}
    assert {"delivery_state", "delivery_attempts", "lease_owner", "provider_ticket_id"}.issubset(inv_cols)
    donor_cols = {c["name"] for c in insp.get_columns("lifeline_donors")}
    assert {"device_installation_id", "device_updated_at"}.issubset(donor_cols)

    with engine.connect() as conn:
        assert conn.execute(text("SELECT delivery_state FROM lifeline_invites WHERE id='i_mig'")).scalar() == "QUEUED"
        assert conn.execute(text("SELECT state FROM lifeline_holds WHERE id='hd_mig'")).scalar() == "HELD"
        assert conn.execute(text("SELECT qr_consent_granted FROM patients WHERE id='p_mig'")).scalar() == 1
        assert conn.execute(text("SELECT bank FROM lifeline_staff WHERE user_id='u_mig'")).scalar() == "h_mig"
        assert conn.execute(text("SELECT name FROM medicines WHERE id='m_mig'")).scalar() == "Aspirin"

    # Downgrade 0017 -> 0016 -> upgrade 0017 cleanly
    _run_alembic(db_url, "downgrade", "0016_lifeline_pass1")
    insp_down = inspect(engine)
    assert "lifeline_worker_state" not in insp_down.get_table_names()
    assert "lifeline_bridge_requests" not in insp_down.get_table_names()
    _run_alembic(db_url, "upgrade", "head")
    engine.dispose()


def test_real_auth_e2e_p3_01_to_p3_10(isolated_env):
    client, factory, _, _ = isolated_env
    pw = "SyntheticPass#2026"
    with factory() as db:
        setup_synthetic_fixture(db, password=pw)

    req_h = _login_header(client, "requester@lifeline-synthetic.invalid", pw)
    near_h = _login_header(client, "donor_near@lifeline-synthetic.invalid", pw)
    other_h = _login_header(client, "unrelated@lifeline-synthetic.invalid", pw)
    desk_a_h = _login_header(client, "desk_a@lifeline-synthetic.invalid", pw)
    desk_b_h = _login_header(client, "desk_b@lifeline-synthetic.invalid", pw)
    doc_h = _login_header(client, "doctor@lifeline-synthetic.invalid", pw)
    crew_h = _login_header(client, "crew_a@lifeline-synthetic.invalid", pw)
    rx_a_h = _login_header(client, "rx_staff_a@lifeline-synthetic.invalid", pw)

    # Unauthenticated calls fail with 401
    assert client.get("/api/v1/lifeline/board").status_code == 401
    assert client.get("/api/v1/lifeline/ops/metrics").status_code == 401

    # Expired & revoked JWT tokens are rejected
    expired_tok = create_access_token(
        {"sub": "syn_ll_u_requester", "email": "requester@lifeline-synthetic.invalid", "role": "PATIENT", "linked_patient_id": "syn_ll_pat_req"},
        expires_minutes=-5,
    )
    assert client.get("/api/v1/lifeline/board", headers={"Authorization": f"Bearer {expired_tok}"}).status_code == 401

    revoked_jti = "rev_jti_test_1"
    revoked_tok = create_access_token(
        {"sub": "syn_ll_u_requester", "email": "requester@lifeline-synthetic.invalid", "role": "PATIENT", "linked_patient_id": "syn_ll_pat_req", "jti": revoked_jti}
    )
    with factory.begin() as db:
        db.add(RevokedToken(jti=revoked_jti, user_id="syn_ll_u_requester", expires_at=datetime.now(timezone.utc) + timedelta(hours=1)))
    assert client.get("/api/v1/lifeline/board", headers={"Authorization": f"Bearer {revoked_tok}"}).status_code == 401

    # P3-01: Guest transport + retry idempotency produces 1 ambulance assignment
    rec = client.post("/api/v1/lifeline/receipt", json={}).json()["receipt"]
    dispatch_body = {"receipt": rec, "lat": 17.4005, "lon": 78.4005, "fleet": "BLS", "landmark": "Gate 1"}
    r1 = client.post("/api/v1/lifeline/transport", json=dispatch_body)
    r2 = client.post("/api/v1/lifeline/transport", json=dispatch_body)
    assert r1.status_code == 200 and r2.status_code == 200
    assert r1.json()["id"] == r2.json()["id"]
    with factory() as db:
        assert db.query(AmbulanceAssignment).count() == 1

    # P3-02: Family permission enforced — permitted works, revoked rejected
    proof_b64 = base64.b64encode(b"\xff\xd8\xfftestproof").decode()
    assert client.post(
        "/api/v1/lifeline/cases",
        headers=req_h,
        json={"bank": "syn_ll_bank_a", "group": "A+", "product": "PRBC", "units": 1, "member": "syn_ll_pat_fam_rev", "proof": proof_b64, "nonce": "p3-rev-fam-001"},
    ).status_code == 403
    case_res = client.post(
        "/api/v1/lifeline/cases",
        headers=req_h,
        json={"bank": "syn_ll_bank_a", "group": "A+", "product": "PRBC", "units": 1, "member": "syn_ll_pat_fam_ok", "proof": proof_b64, "nonce": "p3-ok-fam-001"},
    )
    assert case_res.status_code == 200
    cid = case_res.json()["id"]

    # P3-03/04: Wrong bank desk cannot verify; correct bank verifies; non-owner blocked from proof
    assert client.post(f"/api/v1/lifeline/cases/{cid}", headers=desk_b_h, json={"action": "verify"}).status_code == 403
    assert client.get(f"/api/v1/lifeline/cases/{cid}/proof", headers=other_h).status_code == 403
    assert client.post(f"/api/v1/lifeline/cases/{cid}", headers=desk_a_h, json={"action": "verify"}).status_code == 200

    # P3-05: Donor accepts, desk scans QR, donated records fulfillment
    acc = client.post(f"/api/v1/lifeline/cases/{cid}", headers=near_h, json={"action": "accept"})
    assert acc.status_code == 200 and acc.json()["token"]
    assert client.post(f"/api/v1/lifeline/cases/{cid}", headers=desk_a_h, json={"action": "scan", "token": acc.json()["token"]}).status_code == 200
    check_tok = client.get("/api/v1/lifeline/board", headers=desk_a_h).json()["cases"][0]["checks"][0]
    assert client.post(f"/api/v1/lifeline/cases/{cid}", headers=desk_a_h, json={"action": "donated", "token": check_tok, "units": 1}).status_code == 200

    # Mid-session staff access revocation immediately blocks desk portal actions
    with factory.begin() as db:
        db.delete(db.get(Access, "syn_ll_u_desk_a"))
    assert client.post(f"/api/v1/lifeline/cases/{cid}", headers=desk_a_h, json={"action": "close", "reason": "Revoked"}).status_code == 403

    # P3-06/07: Pharmacy stock & hold isolation + version guard
    items = client.get("/api/v1/lifeline/stock", headers=req_h).json()["items"]
    lot_a = next(x for x in items if x["id"] == "syn_ll_lot_a1")
    hold_res = client.post(
        "/api/v1/lifeline/holds",
        headers=req_h,
        json={"id": lot_a["id"], "version": lot_a["version"], "units": 1, "nonce": "p3-hold-0001"},
    )
    assert hold_res.status_code == 200
    hid = hold_res.json()["id"]
    assert client.post(f"/api/v1/lifeline/holds/{hid}/release", headers=other_h, json={}).status_code == 403
    assert client.post(
        "/api/v1/lifeline/stock/count",
        headers=rx_a_h,
        json=[{"id": "syn_ll_lot_a1", "version": lot_a["version"], "count": 5}],
    ).status_code == 409
    assert client.post(
        "/api/v1/lifeline/stock/count",
        headers=rx_a_h,
        json=[{"id": "syn_ll_lot_a1", "version": lot_a["version"] + 1, "count": 5}],
    ).status_code == 200

    # P3-08: Medical ID card allowed for doctor/crew, rejected for patient
    qr_tok = "syn_ll_qr_token_" + "x" * 24
    assert client.post("/api/v1/lifeline/card", headers=doc_h, json={"token": qr_tok}).status_code == 200
    assert client.post("/api/v1/lifeline/card", headers=crew_h, json={"token": qr_tok}).status_code == 200
    assert client.post("/api/v1/lifeline/card", headers=other_h, json={"token": qr_tok}).status_code == 403

    # P3-09/10: ops/health minimal & ops/metrics admin-only with zero IDs/PHI + no-store
    health = client.get("/api/v1/lifeline/ops/health")
    assert health.status_code == 200
    assert health.headers.get("cache-control") == "no-store"
    assert set(health.json().keys()) == {"status", "workerStale", "pushMode", "bridgeMode"}

    assert client.get("/api/v1/lifeline/ops/metrics", headers=req_h).status_code == 403
    metrics = client.get("/api/v1/lifeline/ops/metrics", headers=desk_b_h)
    assert metrics.status_code == 200
    assert metrics.headers.get("cache-control") == "no-store"
    raw_metrics = metrics.text
    assert "syn_ll_" not in raw_metrics
    assert "lifeline-synthetic.invalid" not in raw_metrics
    assert "000-000-" not in raw_metrics


def test_ambulance_concurrency_and_terminal_guards(isolated_env):
    client, factory, _, _ = isolated_env
    pw = "CrewPass#2026"
    with factory() as db:
        setup_synthetic_fixture(db, password=pw)
    crew_h = _login_header(client, "crew_a@lifeline-synthetic.invalid", pw)

    # Create two incidents assigned to the same ambulance
    with factory.begin() as db:
        db.add(EmergencyRequest(id="er_1", patient_id="syn_ll_pat_req", patient_name="Synthetic One", latitude=17.4, longitude=78.4, status="AMBULANCE_ASSIGNED", assigned_hospital_id="syn_ll_bank_a", assigned_ambulance_id="syn_ll_amb_bls"))
        db.add(EmergencyRequest(id="er_2", patient_id="syn_ll_pat_other", patient_name="Synthetic Two", latitude=17.4, longitude=78.4, status="AMBULANCE_ASSIGNED", assigned_hospital_id="syn_ll_bank_a", assigned_ambulance_id="syn_ll_amb_bls"))
        db.add(AmbulanceAssignment(id="asg_1", emergency_request_id="er_1", ambulance_id="syn_ll_amb_bls", hospital_id="syn_ll_bank_a", staff_user_id="syn_ll_u_crew_a", status="Assigned"))
        db.add(AmbulanceAssignment(id="asg_2", emergency_request_id="er_2", ambulance_id="syn_ll_amb_bls", hospital_id="syn_ll_bank_a", staff_user_id="syn_ll_u_crew_a", status="Assigned"))

    # Second concurrent acceptance rejected because ambulance holds another active assignment
    assert client.post("/api/v1/ambulances/assignments/asg_1/accept", headers=crew_h).status_code == 409

    # Mark asg_2 Rejected so asg_1 can proceed, then test terminal/backward transition guards
    with factory.begin() as db:
        db.get(AmbulanceAssignment, "asg_2").status = "Rejected"
        db.get(EmergencyRequest, "er_2").status = "CANCELLED"

    # Stale update against CANCELLED incident rejected
    assert client.post("/api/v1/ambulances/assignments/asg_2/status", headers=crew_h, json={"status": "En Route"}).status_code == 409

    # Valid forward transitions, then reject backward En Route after Picked Up and after PATIENT_ARRIVED
    assert client.post("/api/v1/ambulances/assignments/asg_1/accept", headers=crew_h).status_code == 200
    assert client.post("/api/v1/ambulances/assignments/asg_1/status", headers=crew_h, json={"status": "En Route"}).status_code == 200
    assert client.post("/api/v1/ambulances/assignments/asg_1/status", headers=crew_h, json={"status": "Picked Up"}).status_code == 200
    assert client.post("/api/v1/ambulances/assignments/asg_1/status", headers=crew_h, json={"status": "En Route"}).status_code == 409
    assert client.post("/api/v1/ambulances/assignments/asg_1/status", headers=crew_h, json={"status": "Arrived"}).status_code == 200
    assert client.post("/api/v1/ambulances/assignments/asg_1/status", headers=crew_h, json={"status": "En Route"}).status_code == 409


def test_push_worker_durability_leases_and_receipts(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path}/worker.db", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, autoflush=False)
    t0 = datetime(2026, 12, 29, 12, 0, tzinfo=timezone.utc)
    clock, advance = _make_clock(t0)

    with factory.begin() as db:
        db.add(Hospital(id="hw", name="WBank", city="C", latitude=17, longitude=78, address="A", phone="0", verified_badge=True))
        db.add(HospitalFacility(id="fw", hospital_id="hw", facility_code="blood_bank", label="Blood bank", available=True))
        db.add(Case(id="cw", owner="u0", bank="hw", group="A+", product="PRBC", units=2, state="VERIFIED", verified=t0, expires=t0 + timedelta(hours=2), opened=t0, nonce="wn1"))
        for idx, tok in enumerate(["ExponentPushToken[ok1]", "ExponentPushToken[dead1]", "ExponentPushToken[rot1]", "CORRUPT"]):
            uid = f"d{idx}"
            enc = "not-valid-base64-aes" if tok == "CORRUPT" else encrypt_sensitive_json({"token": tok})
            db.add(Donor(user_id=uid, group="A+", lat=17, lon=78, active=True, refreshed=t0, device=enc, device_updated_at=t0))
            db.add(Invite(id=f"iv{idx}", case_id="cw", donor=uid, distance=1.0, state="OFFERED", delivery_state="QUEUED"))

    # 1. Lease exclusion & expired takeover
    with factory() as db:
        assert acquire_worker_lease(db, "worker_A", lease_seconds=20, clock=clock) is True
        assert acquire_worker_lease(db, "worker_B", lease_seconds=20, clock=clock) is False
        advance(25)
        assert acquire_worker_lease(db, "worker_B", lease_seconds=20, clock=clock) is True
        release_worker_lease(db, "worker_B")

    # 2. Undecryptable token isolated; valid ok + DeviceNotRegistered + rotated-token preservation
    def handler(req: httpx.Request) -> httpx.Response:
        if "getReceipts" in str(req.url):
            return httpx.Response(200, json={"data": {"tid_ok": {"status": "ok"}, "tid_rot": {"status": "error", "details": {"error": "DeviceNotRegistered"}}}})
        body = json.loads(req.content.decode())
        tickets = []
        for msg in body:
            if "ok1" in msg["to"]:
                tickets.append({"status": "ok", "id": "tid_ok"})
            elif "rot1" in msg["to"]:
                tickets.append({"status": "ok", "id": "tid_rot"})
            else:
                tickets.append({"status": "error", "details": {"error": "DeviceNotRegistered"}})
        return httpx.Response(200, json={"data": tickets})

    client = httpx.Client(transport=httpx.MockTransport(handler))
    with factory() as db:
        stats = deliver_batch(db, worker_id="w1", clock=clock, client=client, batch_size=2)
        assert stats["accepted"] == 1
        assert stats["invalid"] == 1
        stats2 = deliver_batch(db, worker_id="w1", clock=clock, client=client, batch_size=5)
        assert stats2["accepted"] == 1
        assert stats2["invalid"] == 1  # corrupt isolated

    # Rotate d2 token AFTER send so DeviceNotRegistered receipt must NOT wipe the new token!
    with factory.begin() as db:
        d2 = db.get(Donor, "d2")
        d2.device = encrypt_sensitive_json({"token": "ExponentPushToken[new_rotated]"})
        d2.device_updated_at = clock() + timedelta(seconds=10)

    advance(15)
    with factory() as db:
        rec_stats = check_receipts(db, clock=clock, client=client)
        assert rec_stats["ok"] == 1
        assert db.get(Invite, "iv0").delivery_state == "RECEIPT_OK"
        assert db.get(Donor, "d1").device is None  # dead token cleared
        assert db.get(Donor, "d2").device is not None  # newer rotated token preserved!
        assert db.get(Invite, "iv3").delivery_state == "INVALID_DESTINATION"

    # 3. 429 Retry-After, timeout, malformed, credential error fast-fail, disabled push tick
    with factory.begin() as db:
        db.add(Donor(user_id="d_retry", group="A+", lat=17, lon=78, active=True, refreshed=clock(), device=encrypt_sensitive_json({"token": "ExponentPushToken[r1]"}), device_updated_at=clock()))
        db.add(Invite(id="iv_r", case_id="cw", donor="d_retry", distance=1.0, state="OFFERED", delivery_state="QUEUED"))

    c429 = httpx.Client(transport=httpx.MockTransport(lambda _r: httpx.Response(429, headers={"Retry-After": "30"})))
    with factory() as db:
        st = deliver_batch(db, worker_id="w1", clock=clock, client=c429, max_attempts=3)
        assert st["retry"] == 1
        inv = db.get(Invite, "iv_r")
        assert inv.delivery_state == "RETRY_SCHEDULED"
        assert utc(inv.next_attempt_at) >= clock() + timedelta(seconds=29)

    advance(40)
    ccred = httpx.Client(transport=httpx.MockTransport(lambda _r: httpx.Response(401)))
    with factory() as db:
        st = deliver_batch(db, worker_id="w1", clock=clock, client=ccred, max_attempts=5)
        assert st["exhausted"] == 1
        assert db.get(Invite, "iv_r").delivery_state == "EXHAUSTED"

    # Disabled push still runs tick() and updates WorkerState heartbeat
    with factory() as db:
        res = run_worker_cycle(db, "w_tick", push_enabled=False, clock=clock)
        assert res["skipped"] is False
        assert db.get(WorkerState, WORKER_NAME).last_cycle_ok_at is not None

    # Operator recovery & requeue exhausted
    with factory() as db:
        assert requeue_exhausted_invites(db, limit=10, clock=clock) == 1
        assert db.get(Invite, "iv_r").delivery_state == "QUEUED"
        assert recover_stuck_worker_state(db, force=True, clock=clock)["workerLeaseCleared"] is True

    # Empty queue cycle + hold expiry check
    with factory.begin() as db:
        db.add(PharmacyPartner(id="rxw", name="RX", license_number="L", area="A", city="C", phone="0"))
        db.add(Lot(id="lw", pharmacy="rxw", name="D", salt="S", strength="1", batch="B", expiry="2099-01-01", count=1, observed=clock()))
        db.add(Hold(id="hw1", owner="u0", lot="lw", units=1, expires=clock() - timedelta(seconds=5), state="HELD", nonce="hn1"))
    with factory() as db:
        run_worker_cycle(db, "w_empty", push_enabled=False, clock=clock)
        assert db.get(Hold, "hw1").state == "EXPIRED"

    # Mid-flight cancellation beats stale worker retry commit
    with factory.begin() as db:
        inv = db.get(Invite, "iv_r")
        inv.state = "OFFERED"
        inv.delivery_state = "QUEUED"
        inv.next_attempt_at = clock()

    def cancel_mid_flight(_r: httpx.Request) -> httpx.Response:
        with factory.begin() as inner_db:
            inner_db.get(Invite, "iv_r").state = "WITHDRAWN"
        return httpx.Response(503)

    c_cancel = httpx.Client(transport=httpx.MockTransport(cancel_mid_flight))
    with factory() as db:
        deliver_batch(db, worker_id="w_cancel", clock=clock, client=c_cancel)
        assert db.get(Invite, "iv_r").delivery_state == "CANCELLED"

    # Partial / malformed receipt response fails cleanly without crashing
    c_bad_rec = httpx.Client(transport=httpx.MockTransport(lambda _r: httpx.Response(200, json={"unexpected": True})))
    with factory.begin() as db:
        db.add(Donor(user_id="d_rec_fail", group="A+", lat=17, lon=78, active=True, refreshed=clock()))
        db.add(Invite(id="iv_rec_fail", case_id="cw", donor="d_rec_fail", distance=1.0, state="OFFERED", delivery_state="TICKET_ACCEPTED", provider_ticket_id="tid_x", sent=clock()))
    with factory() as db:
        r_fail = check_receipts(db, clock=clock, client=c_bad_rec)
        assert r_fail["failed"] == 1
    engine.dispose()


def test_bridge_provider_idempotency_and_signed_webhook(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path}/bridge.db", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, autoflush=False)
    t0 = datetime(2026, 12, 29, 12, 0, tzinfo=timezone.utc)
    clock, advance = _make_clock(t0)

    # Host allowlist + HTTPS enforcement
    monkeypatch.setenv("LIFELINE_BRIDGE_ALLOWED_HOSTS", "bridge.approved.example")
    assert is_bridge_url_valid("http://bridge.approved.example/call") is False
    assert is_bridge_url_valid("https://evil.example/call") is False
    assert is_bridge_url_valid("https://bridge.approved.example/call") is True

    # RedirectBlocked check
    c_redir = httpx.Client(transport=httpx.MockTransport(lambda _r: httpx.Response(302, headers={"Location": "https://evil.example"})))
    p_redir = HttpBridgeProvider("https://bridge.approved.example/call", "sec", client=c_redir)
    with factory() as db:
        with pytest.raises(Exception) as exc:
            request_masked_call(db, kind="donor", record_id="c1", caller_ref="u1", expires_at=t0 + timedelta(hours=1), provider=p_redir, clock=clock)
        assert exc.value.status_code == 503
        assert db.query(BridgeRequest).first().error_code == "RedirectBlocked"

    # Idempotency deduplication within 30s bucket (returns ACCEPTED_BY_GATEWAY, never CONNECTED)
    calls = {"n": 0}

    def ok_handler(_r: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        return httpx.Response(200, json={"callId": "gw_123"})

    p_ok = HttpBridgeProvider("https://bridge.approved.example/call", "sec", client=httpx.Client(transport=httpx.MockTransport(ok_handler)))
    advance(60)
    with factory() as db:
        first = request_masked_call(db, kind="donor", record_id="c2", caller_ref="u1", expires_at=t0 + timedelta(hours=1), provider=p_ok, clock=clock)
        second = request_masked_call(db, kind="donor", record_id="c2", caller_ref="u1", expires_at=t0 + timedelta(hours=1), provider=p_ok, clock=clock)
        db.commit()
    assert first["status"] == "ACCEPTED_BY_GATEWAY" and first["deduplicated"] is False
    assert second["deduplicated"] is True
    assert calls["n"] == 1

    # Webhook signature verification: fail closed without secret, replay guard, invalid sig, monotonic transitions
    raw = json.dumps({"providerRef": "gw_123", "status": "CONNECTED"}).encode()
    ts = str(int(clock().timestamp()))
    with pytest.raises(Exception) as exc_unconf:
        verify_bridge_webhook_signature(raw, ts, "sha256=dead", secret="", clock=clock)
    assert exc_unconf.value.status_code == 503

    secret = "whsec_test_123456"
    good_sig = "sha256=" + hmac.new(secret.encode(), f"{ts}.".encode() + raw, hashlib.sha256).hexdigest()
    verify_bridge_webhook_signature(raw, ts, good_sig, secret=secret, clock=clock)

    with pytest.raises(Exception) as exc_bad:
        verify_bridge_webhook_signature(raw, ts, "sha256=bad", secret=secret, clock=clock)
    assert exc_bad.value.status_code == 401

    old_ts = str(int(clock().timestamp()) - 900)
    old_sig = "sha256=" + hmac.new(secret.encode(), f"{old_ts}.".encode() + raw, hashlib.sha256).hexdigest()
    with pytest.raises(Exception) as exc_old:
        verify_bridge_webhook_signature(raw, old_ts, old_sig, secret=secret, clock=clock)
    assert exc_old.value.status_code == 401

    with factory() as db:
        assert apply_bridge_webhook_status(db, request_id=None, provider_ref="gw_123", next_status="CONNECTED", clock=clock)["status"] == "CONNECTED"
        assert apply_bridge_webhook_status(db, request_id=None, provider_ref="gw_123", next_status="CONNECTED", clock=clock)["duplicate"] is True
        # Late lower-rank status ignored
        assert apply_bridge_webhook_status(db, request_id=None, provider_ref="gw_123", next_status="ACCEPTED_BY_GATEWAY", clock=clock)["ignored"] is True
        assert apply_bridge_webhook_status(db, request_id=None, provider_ref="gw_123", next_status="ENDED", clock=clock)["status"] == "ENDED"
    engine.dispose()


def test_redaction_canary_preflight_and_synthetic_guards(tmp_path, monkeypatch, caplog):
    # Path redaction masks dynamic IDs
    assert _redact_path("/api/v1/lifeline/cases/case_abc123/proof") == "/api/v1/lifeline/cases/:id/proof"
    assert _redact_path("/api/v1/lifeline/holds/hold_999/release") == "/api/v1/lifeline/holds/:id/release"
    assert _redact_path("/api/v1/lifeline/beds/er_555") == "/api/v1/lifeline/beds/:id"
    assert _redact_path("/api/v1/lifeline/bridge/donor/case_xyz") == "/api/v1/lifeline/bridge/donor/:id"

    # Synthetic safety guards refuse production, port 55489, missing env flag, or missing confirmation
    monkeypatch.setenv("LIFELINE_DISPOSABLE_ENV", "0")
    with pytest.raises(RuntimeError):
        assert_disposable_target(confirm_disposable=True, db_url="sqlite:///:memory:", env_name="development")
    monkeypatch.setenv("LIFELINE_DISPOSABLE_ENV", "1")
    with pytest.raises(RuntimeError):
        assert_disposable_target(confirm_disposable=False, db_url="sqlite:///:memory:", env_name="development")
    with pytest.raises(RuntimeError):
        assert_disposable_target(confirm_disposable=True, db_url="sqlite:///:memory:", env_name="production")
    with pytest.raises(RuntimeError):
        assert_disposable_target(confirm_disposable=True, db_url="postgresql://u:p@127.0.0.1:55489/db", env_name="development")

    # Setup + cleanup + preflight redaction canary
    engine = create_engine(f"sqlite:///{tmp_path}/syn.db", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, autoflush=False)
    monkeypatch.setenv("LIFELINE_BRIDGE_URL", "https://bridge.example/call")
    monkeypatch.setenv("LIFELINE_BRIDGE_KEY", "")  # partial config must FAIL preflight
    get_settings.cache_clear()
    try:
        with caplog.at_level(logging.INFO), factory() as db:
            setup_synthetic_fixture(db, password="CanaryPassword!99")
            code, report = run_preflight(db)
            assert code == 2
            assert report["checks"]["providers"]["status"] == "FAIL"
            blob = json.dumps(report) + caplog.text
            assert "CanaryPassword!99" not in blob
            assert "syn_ll_qr_token_" not in blob
            assert "000-000-0999" not in blob
            removed = cleanup_synthetic_fixture(db)
            assert removed["users"] == 10
            assert db.query(User).count() == 0
    finally:
        get_settings.cache_clear()
    engine.dispose()
