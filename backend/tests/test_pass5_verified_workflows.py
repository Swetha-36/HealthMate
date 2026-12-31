"""Comprehensive Pass 5 tests: authority, idempotency, concurrency, diagnostics, pharmacy, outbox, and migration."""
import io
import os
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from alembic import command
from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app as fastapi_app
from app.models.care_workflows import CareFacilityAssignment, PharmacyInventoryLedger
from app.models.diagnostics_recovery import DiagnosticBooking
from app.models.domain import MedicalDocument, Medicine, Notification, Patient, User
from app.models.pharmacy import PharmacyOrder
from app.services.care_workflow_core import default_facility_tenant
from app.tasks.care_workflows import process_outbox_batch


def _hdrs(token: str, *, tenant_id: str | None = None, idemp: str | None = None, corr: str | None = None) -> dict[str, str]:
    h = {"Authorization": f"Bearer {token}"}
    if tenant_id:
        h["X-Tenant-Id"] = tenant_id
    if idemp:
        h["Idempotency-Key"] = idemp
    if corr:
        h["X-Correlation-Id"] = corr
    return h


def _login(client: TestClient, email: str) -> str:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "DemoCare@2026"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture()
def p5_env(monkeypatch):
    tmp = tempfile.mkdtemp(prefix="hm_p5_")
    db_path = Path(tmp) / "p5.sqlite"
    upload_dir = Path(tmp) / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setenv("ENVIRONMENT", "test")
    monkeypatch.setenv("REDIS_URL", "")
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    get_settings.cache_clear()
    from app.routers import patient_family as pf_router
    prev_pf_upload = pf_router.settings.upload_dir
    pf_router.settings.upload_dir = str(upload_dir)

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
        db.add_all([
            User(id="u_admin", email="admin@p5.local", password_hash=pw, role="SUPER_ADMIN", full_name="Super Admin", active=True),
            User(id="u_pat_a", email="pata@p5.local", password_hash=pw, role="PATIENT", full_name="Patient A", linked_patient_id="p_a", active=True),
            User(id="u_pat_b", email="patb@p5.local", password_hash=pw, role="PATIENT", full_name="Patient B", linked_patient_id="p_b", active=True),
            User(id="u_lab_a", email="laba@p5.local", password_hash=pw, role="LAB_STAFF", full_name="Lab A Staff", linked_provider_id="sp_lab_a", active=True),
            User(id="u_lab_b", email="labb@p5.local", password_hash=pw, role="LAB_STAFF", full_name="Lab B Staff", linked_provider_id="sp_lab_b", active=True),
            User(id="u_lab_unassigned", email="labu@p5.local", password_hash=pw, role="LAB_STAFF", full_name="Lab Unassigned", linked_provider_id="sp_lab_a", active=True),
            User(id="u_rx_a_ver", email="rxaver@p5.local", password_hash=pw, role="PHARMACY_STAFF", full_name="Rx A Verifier", linked_provider_id="sp_rx_a", active=True),
            User(id="u_rx_a_ops", email="rxaops@p5.local", password_hash=pw, role="PHARMACY_STAFF", full_name="Rx A Ops", linked_provider_id="sp_rx_a", active=True),
            User(id="u_rx_b", email="rxb@p5.local", password_hash=pw, role="PHARMACY_STAFF", full_name="Rx B Staff", linked_provider_id="sp_rx_b", active=True),
        ])
        from app.models.ecosystem import ServiceProvider
        for sp_id, uid, ptype, name in [
            ("sp_lab_a", "u_lab_a", "LAB", "Lab A Org"),
            ("sp_lab_b", "u_lab_b", "LAB", "Lab B Org"),
            ("sp_rx_a", "u_rx_a_ver", "PHARMACY", "Pharmacy A Org"),
            ("sp_rx_b", "u_rx_b", "PHARMACY", "Pharmacy B Org"),
        ]:
            db.add(ServiceProvider(
                id=sp_id, user_id=uid, provider_type=ptype, display_name=name,
                organization_name=name, qualifications="Verified", license_number="LIC-1",
                verification_status="Verified", phone="0000000000", city="Hyderabad",
                area="Jubilee Hills", address="Addr", latitude=17.4, longitude=78.4,
                operating_hours="24x7", available=True,
            ))
        db.flush()
        db.add(Patient(id="p_a", user_id="u_pat_a", full_name="Patient A", email="pata@p5.local"))
        db.add(Patient(id="p_b", user_id="u_pat_b", full_name="Patient B", email="patb@p5.local"))
        # Allow second pharmacy staff to share verified provider sp_rx_a via explicit assignment test
        sp_a = db.get(ServiceProvider, "sp_rx_a")
        if sp_a:
            sp_a.user_id = None  # shared facility provider
        sp_la = db.get(ServiceProvider, "sp_lab_a")
        if sp_la:
            sp_la.user_id = None

    try:
        with TestClient(fastapi_app) as client:
            yield client, TestingSession, upload_dir
    finally:
        pf_router.settings.upload_dir = prev_pf_upload
        fastapi_app.dependency_overrides.clear()
        limiter.reset()
        engine.dispose()
        get_settings.cache_clear()
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)


def test_patient_cannot_advance_diagnostics_or_pharmacy_generic_routes(p5_env):
    client, testing_session, _ = p5_env
    pat_tok = _login(client, "pata@p5.local")
    admin_tok = _login(client, "admin@p5.local")
    lab_tok = _login(client, "laba@p5.local")
    labs = client.get("/api/v1/diagnostics/labs", headers=_hdrs(pat_tok)).json()["labs"]
    book = client.post(
        "/api/v1/diagnostics/bookings",
        headers=_hdrs(pat_tok),
        json={
            "patientName": "Patient A",
            "labId": labs[0]["id"],
            "bookingType": "home_collection",
            "scheduledDate": "2026-12-31",
            "slotTime": "08:00 AM",
            "collectionAddress": "Plot 1, Hyderabad",
            "tests": [{"code": "HBA1C", "name": "HbA1c", "category": "Diabetes", "fastingRequired": False, "priceInr": 490}],
        },
    )
    assert book.status_code == 201
    bid = book.json()["id"]
    assert book.json()["technicianName"] is None
    assert book.json()["sourceVerified"] is False

    # Patient gets 403; staff/admin gets 410 Gone on retired generic route.
    assert client.post(f"/api/v1/diagnostics/bookings/{bid}/advance-status", headers=_hdrs(pat_tok)).status_code == 403
    assert client.post(f"/api/v1/diagnostics/bookings/{bid}/advance-status", headers=_hdrs(lab_tok)).status_code == 410
    assert client.post(f"/api/v1/diagnostics/bookings/{bid}/advance-status", headers=_hdrs(admin_tok)).status_code == 410

    partners = client.get("/api/v1/pharmacy/partners", headers=_hdrs(pat_tok)).json()["partners"]
    ord_res = client.post(
        "/api/v1/pharmacy/orders",
        headers=_hdrs(pat_tok),
        json={
            "patientScope": "self",
            "recipientName": "Patient A",
            "deliveryCity": "Hyderabad",
            "deliveryAddress": "Plot 1, Hyderabad",
            "recipientPhone": "+91 98480 00101",
            "pharmacyId": partners[0]["id"],
            "pharmacistCallbackRequested": True,
            "paymentMethod": "cod",
            "items": [{"medicineName": "Dolo 650", "rxRequired": False, "packQuantity": 1, "unitsPerPack": 15}],
        },
    )
    assert ord_res.status_code == 201
    oid = ord_res.json()["id"]
    assert ord_res.json()["courierName"] is None
    assert ord_res.json()["invoiceAvailable"] is False
    assert client.post(f"/api/v1/pharmacy/orders/{oid}/advance-status", headers=_hdrs(pat_tok)).status_code == 403
    assert client.post(f"/api/v1/pharmacy/orders/{oid}/advance-status", headers=_hdrs(admin_tok)).status_code == 410

    with testing_session() as db:
        assert db.get(DiagnosticBooking, bid).status == "booked"
        assert db.get(PharmacyOrder, oid).status == "placed"
        assert db.query(MedicalDocument).count() == 0


def test_diagnostics_end_to_end_verified_artifact_correction_and_isolation(p5_env):
    client, testing_session, upload_dir = p5_env
    admin_tok = _login(client, "admin@p5.local")
    pat_a = _login(client, "pata@p5.local")
    pat_b = _login(client, "patb@p5.local")
    lab_a = _login(client, "laba@p5.local")
    lab_b = _login(client, "labb@p5.local")
    lab_u = _login(client, "labu@p5.local")

    labs = client.get("/api/v1/diagnostics/labs", headers=_hdrs(pat_a)).json()["labs"]
    lab_a_id, lab_b_id = labs[0]["id"], labs[1]["id"]
    tenant_a = default_facility_tenant("LAB", lab_a_id)
    tenant_b = default_facility_tenant("LAB", lab_b_id)

    # Admin explicitly assigns Lab A and Lab B staff (no auto-mapping!).
    grant_a = client.post(
        "/api/v1/admin/facility-assignments",
        headers=_hdrs(admin_tok),
        json={
            "userId": "u_lab_a", "facilityType": "LAB", "facilityId": lab_a_id, "tenantId": tenant_a,
            "capabilities": ["LAB_ACCEPT", "LAB_ASSIGN_TECH", "LAB_COLLECT", "LAB_PROCESS", "LAB_RELEASE", "LAB_CORRECT", "LAB_REJECT"],
            "verificationEvidenceRef": "ev:lab-a-onboarding-001", "credentialVerified": True,
        },
    )
    assert grant_a.status_code == 201, grant_a.text
    assign_a_id = grant_a.json()["id"]

    grant_b = client.post(
        "/api/v1/admin/facility-assignments",
        headers=_hdrs(admin_tok),
        json={
            "userId": "u_lab_b", "facilityType": "LAB", "facilityId": lab_b_id, "tenantId": tenant_b,
            "capabilities": ["LAB_ACCEPT", "LAB_ASSIGN_TECH", "LAB_COLLECT", "LAB_PROCESS", "LAB_RELEASE"],
            "verificationEvidenceRef": "ev:lab-b-onboarding-001", "credentialVerified": True,
        },
    )
    assert grant_b.status_code == 201

    # Patient A books with Lab A.
    book = client.post(
        "/api/v1/diagnostics/bookings",
        headers=_hdrs(pat_a),
        json={
            "patientName": "Patient A", "labId": lab_a_id, "bookingType": "home_collection",
            "scheduledDate": "2026-12-31", "slotTime": "07:30 AM", "collectionAddress": "Plot 1, Hyderabad",
            "tests": [{"code": "HBA1C", "name": "HbA1c", "category": "Diabetes", "fastingRequired": False, "priceInr": 490}],
        },
    )
    assert book.status_code == 201
    bid = book.json()["id"]
    otp = book.json()["verificationOtp"]

    # Isolation: Lab B & unassigned cannot see/act; missing UUID header rejected 400; tenant mismatch 403.
    assert client.get("/api/v1/diagnostics/staff/queue", headers=_hdrs(lab_u)).status_code == 403
    assert client.get(f"/api/v1/diagnostics/staff/bookings/{bid}", headers=_hdrs(lab_b)).status_code == 403
    assert client.get("/api/v1/diagnostics/staff/queue", headers=_hdrs(lab_b)).json()["bookings"] == []
    assert client.get(f"/api/v1/diagnostics/bookings/{bid}", headers=_hdrs(pat_b)).status_code == 403
    assert client.post(f"/api/v1/diagnostics/bookings/{bid}/accept-assign", headers=_hdrs(lab_a), json={
        "expectedVersion": 1, "technicianName": "Tech 1", "evidenceRef": "ev:assign-1",
    }).status_code == 400

    # Wrong tenant header -> 403.
    assert client.post(
        f"/api/v1/diagnostics/bookings/{bid}/accept-assign",
        headers=_hdrs(lab_a, tenant_id=tenant_b, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 1, "technicianName": "Tech 1", "evidenceRef": "ev:assign-1"},
    ).status_code == 403

    # Accept & assign with idempotency replay + reused-key different-payload conflict.
    ik_assign = str(uuid.uuid4())
    r1 = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/accept-assign",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=ik_assign, corr=str(uuid.uuid4())),
        json={"expectedVersion": 1, "technicianName": "Synth Tech", "evidenceRef": "ev:assign-1"},
    )
    assert r1.status_code == 200 and r1.json()["status"] == "technician_assigned" and r1.json()["version"] == 2
    r1_dup = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/accept-assign",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=ik_assign, corr=str(uuid.uuid4())),
        json={"expectedVersion": 1, "technicianName": "Synth Tech", "evidenceRef": "ev:assign-1"},
    )
    assert r1_dup.status_code == 200 and r1_dup.json()["version"] == 2
    r1_conflict = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/accept-assign",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=ik_assign, corr=str(uuid.uuid4())),
        json={"expectedVersion": 1, "technicianName": "Different Tech", "evidenceRef": "ev:assign-1"},
    )
    assert r1_conflict.status_code == 409

    # Stale version conflict returns structured error.
    stale = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/collect-sample",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 1, "verificationOtp": otp, "specimenRef": "SPC-1", "accessionNumber": "ACC-1", "evidenceRef": "ev:col"},
    )
    assert stale.status_code == 409 and stale.json()["detail"]["current_version"] == 2 and stale.json()["detail"]["retryable"] is True

    # Sample reject -> recollect -> wrong OTP denied -> valid collect -> processing.
    rej_s = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/reject-sample",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 2, "reason": "Hemolyzed sample", "evidenceRef": "ev:sr1"},
    )
    assert rej_s.status_code == 200 and rej_s.json()["status"] == "sample_rejected"
    recol = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/accept-assign",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 3, "technicianName": "Synth Tech", "evidenceRef": "ev:recol"},
    )
    assert recol.status_code == 200 and recol.json()["status"] == "technician_assigned"
    assert client.post(
        f"/api/v1/diagnostics/bookings/{bid}/collect-sample",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 4, "verificationOtp": "0000", "specimenRef": "SPC-9", "accessionNumber": "ACC-9", "evidenceRef": "ev:cbad"},
    ).status_code == 403
    col = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/collect-sample",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 4, "verificationOtp": otp, "specimenRef": "SPC-9", "accessionNumber": "ACC-9", "evidenceRef": "ev:cok"},
    )
    assert col.status_code == 200 and col.json()["status"] == "sample_collected"
    proc = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/start-processing",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 5, "evidenceRef": "ev:proc"},
    )
    assert proc.status_code == 200 and proc.json()["status"] == "processing"

    # Bad signature artifact rejected 400 (zero fake docs!).
    bad_rel = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/release-report",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        data={"expectedVersion": "6", "specimenRef": "SPC-9", "accessionNumber": "ACC-9", "evidenceRef": "ev:rel"},
        files={"file": ("fake.pdf", io.BytesIO(b"not a pdf"), "application/pdf")},
    )
    assert bad_rel.status_code == 400

    # Valid encrypted PDF release (report-only, zero template measurements!).
    pdf_v1 = b"%PDF-1.4\n% synthetic lab artifact v1\n"
    rel_key = str(uuid.uuid4())
    rel = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/release-report",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=rel_key, corr=str(uuid.uuid4())),
        data={"expectedVersion": "6", "specimenRef": "SPC-9", "accessionNumber": "ACC-9", "evidenceRef": "ev:rel1"},
        files={"file": ("report_v1.pdf", io.BytesIO(pdf_v1), "application/pdf")},
    )
    assert rel.status_code == 200, rel.text
    b_v1 = rel.json()
    assert b_v1["status"] == "report_ready" and b_v1["sourceVerified"] is True
    assert b_v1["currentReportVersion"] == 1 and b_v1["reportSummary"] == []
    assert b_v1["reportVersions"][0]["clinicalSigned"] is False
    doc_v1_id = b_v1["reportRecordId"]

    # Retry identical release -> same document, no duplicate.
    rel_dup = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/release-report",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=rel_key, corr=str(uuid.uuid4())),
        data={"expectedVersion": "6", "specimenRef": "SPC-9", "accessionNumber": "ACC-9", "evidenceRef": "ev:rel1"},
        files={"file": ("report_v1.pdf", io.BytesIO(pdf_v1), "application/pdf")},
    )
    assert rel_dup.status_code == 200 and rel_dup.json()["reportRecordId"] == doc_v1_id

    # Patient A downloads exact PDF; Patient B denied 403.
    dl = client.get(f"/api/v1/medical-documents/{doc_v1_id}/download", headers=_hdrs(pat_a))
    assert dl.status_code == 200 and dl.content == pdf_v1
    assert client.get(f"/api/v1/medical-documents/{doc_v1_id}/download", headers=_hdrs(pat_b)).status_code == 403

    # Outbox worker delivers 1 deduplicated notification even if run twice.
    with testing_session() as db:
        assert process_outbox_batch(db)["processed"] == 1
        assert process_outbox_batch(db)["processed"] == 0
        assert db.query(Notification).filter(Notification.category == "LAB_REPORT_READY").count() == 1

    # Corrected report v2 supersedes v1.
    pdf_v2 = b"%PDF-1.4\n% synthetic corrected lab artifact v2\n"
    corr_res = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/correct-report",
        headers=_hdrs(lab_a, tenant_id=tenant_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        data={
            "expectedVersion": "7", "specimenRef": "SPC-9", "accessionNumber": "ACC-9",
            "evidenceRef": "ev:corr2", "correctionReason": "Updated analyzer calibration",
        },
        files={"file": ("report_v2.pdf", io.BytesIO(pdf_v2), "application/pdf")},
    )
    assert corr_res.status_code == 200, corr_res.text
    b_v2 = corr_res.json()
    assert b_v2["currentReportVersion"] == 2
    assert b_v2["reportRecordId"] != doc_v1_id
    with testing_session() as db:
        assert db.get(MedicalDocument, doc_v1_id).is_current is False
        assert db.get(MedicalDocument, b_v2["reportRecordId"]).is_current is True
        assert process_outbox_batch(db)["processed"] == 1

    # Revoke Lab A assignment -> immediate 403 denial.
    rev = client.post(f"/api/v1/admin/facility-assignments/{assign_a_id}/revoke", headers=_hdrs(admin_tok), json={"reason": "Shift ended"})
    assert rev.status_code == 200
    assert client.get("/api/v1/diagnostics/staff/queue", headers=_hdrs(lab_a)).status_code == 403
    assert any(upload_dir.iterdir())


def test_pharmacy_e2e_separation_ledger_partial_delivery_and_single_apply(p5_env):
    client, testing_session, _ = p5_env
    admin_tok = _login(client, "admin@p5.local")
    pat_a = _login(client, "pata@p5.local")
    rx_ver = _login(client, "rxaver@p5.local")
    rx_ops = _login(client, "rxaops@p5.local")
    rx_b = _login(client, "rxb@p5.local")

    partners = client.get("/api/v1/pharmacy/partners", headers=_hdrs(pat_a)).json()["partners"]
    ph_a, ph_b = partners[0]["id"], partners[1]["id"]
    ten_a = default_facility_tenant("PHARMACY", ph_a)
    ten_b = default_facility_tenant("PHARMACY", ph_b)

    # Separate verify capability from pack/dispatch/deliver.
    client.post("/api/v1/admin/facility-assignments", headers=_hdrs(admin_tok), json={
        "userId": "u_rx_a_ver", "facilityType": "PHARMACY", "facilityId": ph_a, "tenantId": ten_a,
        "capabilities": ["PHARMACY_VERIFY", "PHARMACY_REJECT"], "verificationEvidenceRef": "ev:rx-ver", "credentialVerified": True,
    })
    client.post("/api/v1/admin/facility-assignments", headers=_hdrs(admin_tok), json={
        "userId": "u_rx_a_ops", "facilityType": "PHARMACY", "facilityId": ph_a, "tenantId": ten_a,
        "capabilities": ["PHARMACY_PACK", "PHARMACY_DISPATCH", "PHARMACY_DELIVER"], "verificationEvidenceRef": "ev:rx-ops", "credentialVerified": True,
    })
    client.post("/api/v1/admin/facility-assignments", headers=_hdrs(admin_tok), json={
        "userId": "u_rx_b", "facilityType": "PHARMACY", "facilityId": ph_b, "tenantId": ten_b,
        "capabilities": ["PHARMACY_VERIFY", "PHARMACY_PACK", "PHARMACY_DISPATCH", "PHARMACY_DELIVER"], "verificationEvidenceRef": "ev:rx-b", "credentialVerified": True,
    })

    # Seed authoritative inventory ledger (on_hand=3).
    inv = client.post(
        "/api/v1/pharmacy/staff/inventory",
        headers=_hdrs(rx_ver, tenant_id=ten_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"pharmacyId": ph_a, "medicineName": "Metformin HCl", "dosage": "500mg", "onHand": 3},
    )
    assert inv.status_code == 200 and inv.json()["available"] == 3

    # Patient A creates discontinued/low-stock med (must NOT auto-activate on delivery!).
    med_res = client.post("/api/v1/medicines", headers=_hdrs(pat_a), json={
        "name": "Metformin HCl", "category": "Diabetes", "dosage": "500mg", "type": "Tablet",
        "frequency": "Twice daily", "timings": ["08:00", "20:00"], "foodInstruction": "After food",
        "pillsRemaining": 4, "refillThreshold": 5,
    })
    med_id = med_res.json().get("medicine", med_res.json())["id"]
    client.post(f"/api/v1/medicines/{med_id}/discontinue", headers=_hdrs(pat_a))

    # Attach current prescription record.
    rx_doc = client.post(
        "/api/v1/medical-documents/upload",
        headers=_hdrs(pat_a),
        data={"title": "Metformin Rx", "category": "Prescription"},
        files={"file": ("rx.pdf", io.BytesIO(b"%PDF-1.4\n% rx\n"), "application/pdf")},
    )
    assert rx_doc.status_code == 201
    rx_doc_id = rx_doc.json()["document"]["id"]

    # Place 2-pack order.
    ord_res = client.post("/api/v1/pharmacy/orders", headers=_hdrs(pat_a), json={
        "patientScope": "self", "recipientName": "Patient A", "deliveryCity": "Hyderabad",
        "deliveryAddress": "Plot 1, Hyderabad", "recipientPhone": "+91 98480 00101",
        "pharmacyId": ph_a, "prescriptionRecordId": rx_doc_id, "paymentMethod": "cod",
        "items": [{"medicineId": med_id, "medicineName": "Metformin HCl", "dosage": "500mg", "rxRequired": True, "packQuantity": 2, "unitsPerPack": 15}],
    })
    assert ord_res.status_code == 201, ord_res.text
    order = ord_res.json()
    oid, item_id = order["id"], order["items"][0]["id"]

    # Separation of duties & cross-org isolation.
    assert client.post(f"/api/v1/pharmacy/orders/{oid}/verify", headers=_hdrs(rx_ops, tenant_id=ten_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())), json={"expectedVersion": 1, "evidenceRef": "ev:bad"}).status_code == 403
    assert client.get(f"/api/v1/pharmacy/staff/orders/{oid}", headers=_hdrs(rx_b)).status_code == 403

    ver = client.post(
        f"/api/v1/pharmacy/orders/{oid}/verify",
        headers=_hdrs(rx_ver, tenant_id=ten_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 1, "evidenceRef": "ev:rx-verified-1"},
    )
    assert ver.status_code == 200 and ver.json()["status"] == "pharmacist_verified"
    assert client.post(f"/api/v1/pharmacy/orders/{oid}/pack", headers=_hdrs(rx_ver, tenant_id=ten_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())), json={"expectedVersion": 2, "evidenceRef": "ev:bad"}).status_code == 403

    pack = client.post(
        f"/api/v1/pharmacy/orders/{oid}/pack",
        headers=_hdrs(rx_ops, tenant_id=ten_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 2, "evidenceRef": "ev:pack-1"},
    )
    assert pack.status_code == 200 and pack.json()["status"] == "packed"

    disp = client.post(
        f"/api/v1/pharmacy/orders/{oid}/dispatch",
        headers=_hdrs(rx_ops, tenant_id=ten_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 3, "evidenceRef": "ev:disp-1", "courierName": "Courier One"},
    )
    assert disp.status_code == 200 and disp.json()["status"] == "out_for_delivery"
    assert client.post(f"/api/v1/pharmacy/orders/{oid}/cancel", headers=_hdrs(pat_a)).status_code == 409

    # Short-supply delivery: only 1 of 2 packs delivered!
    del_ev = f"dlv_{uuid.uuid4().hex[:8]}"
    dlv = client.post(
        f"/api/v1/pharmacy/orders/{oid}/deliver",
        headers=_hdrs(rx_ops, tenant_id=ten_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 4, "deliveryEventId": del_ev, "evidenceRef": "ev:pod-1", "lineDeliveredPacks": {item_id: 1}},
    )
    assert dlv.status_code == 200, dlv.text
    assert dlv.json()["status"] == "delivered" and dlv.json()["hasReconciliationIssue"] is True
    assert dlv.json()["fulfillmentLines"][0]["discrepancyStatus"] == "SHORT_SUPPLY"

    # Repeated delivery callback with different Idempotency-Key deduplicates!
    dlv_dup = client.post(
        f"/api/v1/pharmacy/orders/{oid}/deliver",
        headers=_hdrs(rx_ops, tenant_id=ten_a, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 4, "deliveryEventId": del_ev, "evidenceRef": "ev:pod-1", "lineDeliveredPacks": {item_id: 1}},
    )
    assert dlv_dup.status_code == 200

    # Short-supply held out of automatic balance apply until resolved/confirmed — verify patient confirms 15 units!
    line_id = dlv.json()["fulfillmentLines"][0]["id"]
    with testing_session() as db:
        assert process_outbox_batch(db)["processed"] == 1
        assert db.get(Medicine, med_id).pills_remaining == 4  # NOT inflated to 34!

    conf = client.post(
        f"/api/v1/pharmacy/orders/{oid}/confirm-receipt",
        headers=_hdrs(pat_a),
        json={"lineId": line_id, "receivedUnits": 15, "note": "Received 1 pack of 15"},
    )
    assert conf.status_code == 200
    with testing_session() as db:
        assert process_outbox_batch(db)["processed"] == 1
        assert process_outbox_batch(db)["processed"] == 0
        med = db.get(Medicine, med_id)
        assert med.pills_remaining == 19  # 4 + 15 EXACTLY once!
        assert med.status == "Discontinued"  # Schedule NEVER auto-activated!
        ledger = db.query(PharmacyInventoryLedger).filter_by(pharmacy_id=ph_a).first()
        assert ledger.on_hand == 2 and ledger.reserved == 0


def test_alembic_0020_populated_migration_flags_legacy_and_inventory_runs():
    tmp = tempfile.mkdtemp(prefix="hm_p5_mig_")
    db_path = Path(tmp) / "mig.sqlite"
    url = f"sqlite:///{db_path}"
    backend_dir = Path(__file__).resolve().parents[1]
    prev_db_url = os.environ.get("DATABASE_URL")
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    cfg.set_main_option("path_separator", "os")
    cfg.set_main_option("sqlalchemy.url", url)
    os.environ["DATABASE_URL"] = url
    get_settings.cache_clear()
    try:
        # 1) Fresh DB upgrade 0001 -> 0019 -> 0020 (and repeat 0020 idempotency).
        command.upgrade(cfg, "0019_privacy")
        command.upgrade(cfg, "0020_verified_care_workflows")
        command.upgrade(cfg, "0020_verified_care_workflows")

        # 2) Simulated pre-0020 populated database (without Pass 5 columns) -> stamp 0019 -> upgrade 0020.
        legacy_db = Path(tmp) / "legacy_pre_0020.sqlite"
        legacy_url = f"sqlite:///{legacy_db}"
        cfg_leg = Config(str(backend_dir / "alembic.ini"))
        cfg_leg.set_main_option("script_location", str(backend_dir / "alembic"))
        cfg_leg.set_main_option("path_separator", "os")
        cfg_leg.set_main_option("sqlalchemy.url", legacy_url)
        os.environ["DATABASE_URL"] = legacy_url
        get_settings.cache_clear()
        eng = create_engine(legacy_url)
        with eng.begin() as conn:
            conn.execute(text("CREATE TABLE users (id VARCHAR(64) PRIMARY KEY, email VARCHAR(255), role VARCHAR(40))"))
            conn.execute(text("CREATE TABLE patients (id VARCHAR(64) PRIMARY KEY, user_id VARCHAR(64))"))
            conn.execute(text("CREATE TABLE diagnostic_labs (id VARCHAR(64) PRIMARY KEY, name VARCHAR(200), nabl_accredited BOOLEAN, nabl_cert_number VARCHAR(64), area VARCHAR(120), city VARCHAR(120), distance_km FLOAT, rating FLOAT, supports_home_collection BOOLEAN, supports_imaging_scans BOOLEAN, home_collection_fee_inr FLOAT, report_turnaround_hours INTEGER)"))
            conn.execute(text("CREATE TABLE diagnostic_bookings (id VARCHAR(64) PRIMARY KEY, booking_code VARCHAR(32), user_id VARCHAR(64), patient_name VARCHAR(120), lab_id VARCHAR(64), lab_name VARCHAR(200), booking_type VARCHAR(32), tests_json TEXT, scheduled_date VARCHAR(32), slot_time VARCHAR(32), verification_otp VARCHAR(12), status VARCHAR(32), total_inr FLOAT, report_synced BOOLEAN, created_at DATETIME, updated_at DATETIME)"))
            conn.execute(text("CREATE TABLE pharmacy_partners (id VARCHAR(64) PRIMARY KEY, name VARCHAR(200), license_number VARCHAR(64), area VARCHAR(120), city VARCHAR(120), distance_km FLOAT, eta_minutes INTEGER, rating FLOAT, is_24x7 BOOLEAN, delivery_fee_inr FLOAT, phone VARCHAR(40), is_active BOOLEAN)"))
            conn.execute(text("CREATE TABLE pharmacy_orders (id VARCHAR(64) PRIMARY KEY, order_number VARCHAR(32), user_id VARCHAR(64), patient_scope VARCHAR(32), recipient_name VARCHAR(120), delivery_city VARCHAR(120), delivery_address TEXT, recipient_phone VARCHAR(40), pharmacy_id VARCHAR(64), pharmacy_name VARCHAR(200), pharmacist_callback_requested BOOLEAN, status VARCHAR(32), payment_method VARCHAR(32), subtotal_inr FLOAT, delivery_fee_inr FLOAT, discount_inr FLOAT, total_inr FLOAT, eta_minutes INTEGER, stock_restocked BOOLEAN, is_recurring BOOLEAN, created_at DATETIME, updated_at DATETIME)"))
            conn.execute(text("CREATE TABLE pharmacy_order_items (id VARCHAR(64) PRIMARY KEY, order_id VARCHAR(64), medicine_id VARCHAR(64), medicine_name VARCHAR(160), rx_required BOOLEAN, pack_quantity INTEGER, units_per_pack INTEGER, unit_price_inr FLOAT, line_total_inr FLOAT)"))
            conn.execute(text("CREATE TABLE medical_documents (id VARCHAR(64) PRIMARY KEY, patient_id VARCHAR(64), title VARCHAR(255), category VARCHAR(120), file_name VARCHAR(255), mime_type VARCHAR(120), size_bytes INTEGER, storage_key VARCHAR(255), deleted_at DATETIME, created_at DATETIME, updated_at DATETIME)"))
            conn.execute(text("INSERT INTO users VALUES ('u_leg', 'leg@t.local', 'PATIENT')"))
            conn.execute(text("INSERT INTO patients VALUES ('p_leg', 'u_leg')"))
            conn.execute(text("INSERT INTO diagnostic_labs VALUES ('lab_l', 'Lab L', 1, 'N1', 'A', 'C', 1, 5, 1, 1, 100, 8)"))
            conn.execute(text("INSERT INTO diagnostic_bookings VALUES ('dg_l', 'HM-L-1', 'u_leg', 'Leg', 'lab_l', 'Lab L', 'home_collection', '[]', '2026-01-01', '08:00', '1234', 'report_ready', 100, 1, '2026-01-01', '2026-01-01')"))
            conn.execute(text("INSERT INTO pharmacy_partners VALUES ('ph_l', 'Ph L', 'LIC-L', 'A', 'C', 1, 20, 4.5, 1, 25, '000', 1)"))
            conn.execute(text("INSERT INTO pharmacy_orders VALUES ('po_l', 'HM-RX-L', 'u_leg', 'self', 'Leg', 'C', 'Addr', '000', 'ph_l', 'Ph L', 1, 'delivered', 'upi', 100, 25, 0, 125, 0, 1, 0, '2026-01-01', '2026-01-01')"))
            conn.execute(text("INSERT INTO medical_documents VALUES ('md_l', 'p_leg', 'Old Report', 'Lab Report', 'old.txt', 'text/plain', 10, NULL, NULL, '2026-01-01', '2026-01-01')"))
        command.stamp(cfg_leg, "0019_privacy")
        command.upgrade(cfg_leg, "0020_verified_care_workflows")
        # Repeat upgrade is safe/idempotent.
        command.upgrade(cfg_leg, "0020_verified_care_workflows")
        with eng.connect() as conn:
            assert conn.execute(text("SELECT legacy_unverified FROM diagnostic_bookings WHERE id='dg_l'")).scalar() in (1, True)
            assert conn.execute(text("SELECT legacy_unverified FROM pharmacy_orders WHERE id='po_l'")).scalar() in (1, True)
            assert conn.execute(text("SELECT legacy_unverified FROM medical_documents WHERE id='md_l'")).scalar() in (1, True)
        # Smoke-check read-only legacy inventory script against populated migrated DB.
        import subprocess
        import sys
        inv = subprocess.run(
            [sys.executable, str(backend_dir / "scripts" / "pass5_legacy_inventory.py")],
            cwd=str(backend_dir),
            env={**os.environ, "DATABASE_URL": legacy_url, "ENVIRONMENT": "test", "REDIS_URL": "", "PYTHONPATH": str(backend_dir)},
            capture_output=True,
            text=True,
        )
        assert inv.returncode == 0, inv.stderr
        assert "legacy_unverified" in inv.stdout.lower() or "legacy" in inv.stdout.lower()
        eng.dispose()
    finally:
        if prev_db_url is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = prev_db_url
        get_settings.cache_clear()
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)


def test_staging_production_fail_closed_and_expired_assignment_and_cancel_race(p5_env, monkeypatch):

    from fastapi import HTTPException

    from app.services.care_workflow_core import (
        TestFixtureDeliveryAdapter,
        UnconfiguredLogisticsAdapter,
        get_delivery_adapter,
    )

    client, testing_session, _upload_dir = p5_env
    admin_tok = _login(client, "admin@p5.local")
    pat_a = _login(client, "pata@p5.local")
    lab_a = _login(client, "laba@p5.local")
    ph_a_tok = _login(client, "rxaver@p5.local")

    labs = client.get("/api/v1/diagnostics/labs", headers=_hdrs(pat_a)).json()["labs"]
    lab_a_id = labs[0]["id"]
    tenant_lab = default_facility_tenant("LAB", lab_a_id)
    partners = client.get("/api/v1/pharmacy/partners", headers=_hdrs(pat_a)).json()["partners"]
    ph_a_id = partners[0]["id"]
    tenant_ph = default_facility_tenant("PHARMACY", ph_a_id)

    # Expired lab assignment must be denied (403).
    past = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
    exp_grant = client.post(
        "/api/v1/admin/facility-assignments",
        headers=_hdrs(admin_tok),
        json={
            "userId": "u_lab_a", "facilityType": "LAB", "facilityId": lab_a_id, "tenantId": tenant_lab,
            "capabilities": ["LAB_ACCEPT", "LAB_ASSIGN_TECH", "LAB_REJECT"],
            "verificationEvidenceRef": "ev:expired", "credentialVerified": True, "expiresAt": past,
        },
    )
    assert exp_grant.status_code == 201
    assert client.get("/api/v1/diagnostics/staff/queue", headers=_hdrs(lab_a)).status_code == 403

    # Cross-role access denied (pharmacy staff cannot hit lab queue).
    assert client.get("/api/v1/diagnostics/staff/queue", headers=_hdrs(ph_a_tok)).status_code == 403

    # Booking + valid assignment -> cancel while booked -> stale lab accept MUST return 409.
    book = client.post(
        "/api/v1/diagnostics/bookings",
        headers=_hdrs(pat_a),
        json={
            "patientName": "Patient A", "labId": lab_a_id, "bookingType": "home_collection",
            "scheduledDate": "2026-12-31", "slotTime": "09:00 AM", "collectionAddress": "Plot 9, Hyd",
            "tests": [{"code": "CBC", "name": "CBC", "category": "General", "fastingRequired": False, "priceInr": 300}],
        },
    )
    assert book.status_code == 201
    bid = book.json()["id"]
    with testing_session() as db:
        row = db.query(CareFacilityAssignment).filter_by(user_id="u_lab_a", facility_id=lab_a_id).first()
        row.expires_at = datetime.now(timezone.utc) + timedelta(hours=4)
        db.commit()

    cancel = client.post(f"/api/v1/diagnostics/bookings/{bid}/cancel", headers=_hdrs(pat_a))
    assert cancel.status_code == 200 and cancel.json()["version"] == 2
    stale_accept = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/accept-assign",
        headers=_hdrs(lab_a, tenant_id=tenant_lab, idemp=str(uuid.uuid4()), corr=str(uuid.uuid4())),
        json={"expectedVersion": 1, "technicianName": "Late Tech", "evidenceRef": "ev:late"},
    )
    assert stale_accept.status_code == 409

    # Staging/production environment fails closed for unverified orgs and test adapter.
    monkeypatch.setenv("ENVIRONMENT", "staging")
    get_settings.cache_clear()
    try:
        assert isinstance(get_delivery_adapter(), UnconfiguredLogisticsAdapter)
        with pytest.raises(HTTPException) as exc_info:
            TestFixtureDeliveryAdapter().verify_delivery(order_id="ord_x", delivery_event_id="ev_1", evidence_ref="ref_1")
        assert exc_info.value.status_code == 503
        blocked_lab = client.post(
            "/api/v1/diagnostics/bookings",
            headers=_hdrs(pat_a),
            json={
                "patientName": "Patient A", "labId": lab_a_id, "bookingType": "home_collection",
                "scheduledDate": "2026-12-31", "slotTime": "10:00 AM", "collectionAddress": "Plot 9, Hyd",
                "tests": [{"code": "CBC", "name": "CBC", "category": "General", "fastingRequired": False, "priceInr": 300}],
            },
        )
        assert blocked_lab.status_code == 503
        blocked_ph = client.post(
            "/api/v1/pharmacy/orders",
            headers=_hdrs(pat_a),
            json={
                "patientScope": "self", "recipientName": "Patient A", "deliveryCity": "Hyderabad",
                "deliveryAddress": "Plot 9, Hyderabad", "recipientPhone": "+91 98480 00101",
                "pharmacyId": ph_a_id, "pharmacistCallbackRequested": True, "paymentMethod": "upi",
                "items": [{"medicineName": "Dolo 650", "rxRequired": False, "packQuantity": 1, "unitsPerPack": 15}],
            },
        )
        assert blocked_ph.status_code == 503
    finally:
        monkeypatch.setenv("ENVIRONMENT", "test")
        get_settings.cache_clear()
    assert tenant_ph != tenant_lab
