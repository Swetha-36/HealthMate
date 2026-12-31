"""Backend API tests for Connected Diagnostics, Recovery at Home & Live OPD Queue."""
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
from app.models.domain import Appointment, Doctor, MedicalDocument, Patient, User
from app.services.care_workflow_core import default_facility_tenant


@pytest.fixture()
def diag_client():
    fd, db_path = tempfile.mkstemp(suffix="_diag_opd.sqlite")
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
        db.add(User(id="u_d1", email="diag.pat@test.local", password_hash=pw, role="PATIENT", full_name="Eleanor Vance", linked_patient_id="p_d1", active=True))
        db.add(User(id="u_d2", email="diag.other@test.local", password_hash=pw, role="PATIENT", full_name="Other Patient", linked_patient_id="p_d2", active=True))
        db.add(User(id="u_doc_opd", email="opd.doc@test.local", password_hash=pw, role="DOCTOR", full_name="Dr. Ananya Rao", linked_doctor_id="doc_opd", active=True))
        db.add(User(id="u_lab_opd", email="opd.lab@test.local", password_hash=pw, role="LAB_STAFF", full_name="Lab Tech", linked_provider_id="sp_lab_opd", active=True))
        db.add(User(id="u_adm_opd", email="opd.adm@test.local", password_hash=pw, role="SUPER_ADMIN", full_name="Admin", active=True))
        from app.models.ecosystem import ServiceProvider
        db.add(ServiceProvider(id="sp_lab_opd", user_id="u_lab_opd", provider_type="LAB", display_name="Vijaya", organization_name="Vijaya", qualifications="NABL", license_number="NABL-1", verification_status="Verified", phone="000", city="Hyderabad", area="JH", address="Addr", latitude=17.4, longitude=78.4, operating_hours="24x7", available=True))
        db.flush()
        db.add(Patient(id="p_d1", user_id="u_d1", full_name="Eleanor Vance", email="diag.pat@test.local", gender="Female"))
        db.add(Patient(id="p_d2", user_id="u_d2", full_name="Other Patient", email="diag.other@test.local", gender="Male"))
        db.add(Doctor(id="doc_opd", user_id="u_doc_opd", full_name="Dr. Ananya Rao", specialization="Cardiology"))
        db.flush()
        db.add(
            Appointment(
                id="appt_opd_1",
                booking_code="HM-OPD-101",
                patient_id="p_d1",
                patient_name="Eleanor Vance",
                doctor_id="doc_opd",
                appointment_date="2026-12-26",
                appointment_time="11:00",
                consultation_type="In-Person",
                status="Upcoming",
            )
        )

    try:
        with TestClient(fastapi_app) as client:
            yield client, TestingSession
    finally:
        fastapi_app.dependency_overrides.clear()
        limiter.reset()
        engine.dispose()
        Path(db_path).unlink(missing_ok=True)


def _login(client: TestClient, email: str) -> str:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "DemoCare@2026"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


def test_diagnostics_booking_auto_sync_report_and_recovery_checklist(diag_client):
    client, testing_session = diag_client
    headers = {"Authorization": f"Bearer {_login(client, 'diag.pat@test.local')}"}
    other_headers = {"Authorization": f"Bearer {_login(client, 'diag.other@test.local')}"}

    # 1. Seeded NABL labs
    labs_res = client.get("/api/v1/diagnostics/labs?booking_type=home_collection", headers=headers)
    assert labs_res.status_code == 200
    labs = labs_res.json()["labs"]
    assert len(labs) == 4
    assert all(lab["nablAccredited"] for lab in labs)

    # 2. Book HbA1c + Lipid Profile
    book_res = client.post(
        "/api/v1/diagnostics/bookings",
        headers=headers,
        json={
            "patientName": "Eleanor Vance",
            "labId": labs[0]["id"],
            "bookingType": "home_collection",
            "scheduledDate": "2026-12-27",
            "slotTime": "07:30 AM",
            "collectionAddress": "Plot 42, Jubilee Hills, Hyderabad",
            "tests": [
                {"code": "HBA1C", "name": "HbA1c", "category": "Diabetes", "fastingRequired": False, "priceInr": 490},
                {"code": "LIPID", "name": "Lipid Profile", "category": "Cardiac", "fastingRequired": True, "priceInr": 680},
            ],
        },
    )
    assert book_res.status_code == 201, book_res.text
    bid = book_res.json()["id"]
    otp = book_res.json()["verificationOtp"]
    assert book_res.json()["totalInr"] == 490 + 680 + labs[0]["homeCollectionFeeInr"]

    # 3. Patient self-advance MUST be rejected (403); authorized lab staff completes verified release.
    import io
    import uuid

    from app.tasks.care_workflows import process_outbox_batch
    assert client.post(f"/api/v1/diagnostics/bookings/{bid}/advance-status", headers=headers).status_code == 403

    adm_h = {"Authorization": f"Bearer {_login(client, 'opd.adm@test.local')}"}
    lab_tok = _login(client, "opd.lab@test.local")
    tenant_id = default_facility_tenant("LAB", labs[0]["id"])
    assert client.post(
        "/api/v1/admin/facility-assignments",
        headers=adm_h,
        json={
            "userId": "u_lab_opd", "facilityType": "LAB", "facilityId": labs[0]["id"], "tenantId": tenant_id,
            "capabilities": ["LAB_ACCEPT", "LAB_ASSIGN_TECH", "LAB_COLLECT", "LAB_PROCESS", "LAB_RELEASE"],
            "verificationEvidenceRef": "ev:diag-test", "credentialVerified": True,
        },
    ).status_code == 201
    def lh():
        return {"Authorization": f"Bearer {lab_tok}", "X-Tenant-Id": tenant_id, "Idempotency-Key": str(uuid.uuid4()), "X-Correlation-Id": str(uuid.uuid4())}
    assert client.post(f"/api/v1/diagnostics/bookings/{bid}/accept-assign", headers=lh(), json={"expectedVersion": 1, "technicianName": "Tech", "evidenceRef": "ev:a"}).status_code == 200
    assert client.post(f"/api/v1/diagnostics/bookings/{bid}/collect-sample", headers=lh(), json={"expectedVersion": 2, "verificationOtp": otp, "specimenRef": "SPC-10", "accessionNumber": "ACC-10", "evidenceRef": "ev:c"}).status_code == 200
    assert client.post(f"/api/v1/diagnostics/bookings/{bid}/start-processing", headers=lh(), json={"expectedVersion": 3, "evidenceRef": "ev:p"}).status_code == 200
    rel_key = str(uuid.uuid4())
    rel_h = {"Authorization": f"Bearer {lab_tok}", "X-Tenant-Id": tenant_id, "Idempotency-Key": rel_key, "X-Correlation-Id": str(uuid.uuid4())}
    ready = client.post(
        f"/api/v1/diagnostics/bookings/{bid}/release-report",
        headers=rel_h,
        data={"expectedVersion": "4", "specimenRef": "SPC-10", "accessionNumber": "ACC-10", "evidenceRef": "ev:r"},
        files={"file": ("report.pdf", io.BytesIO(b"%PDF-1.4\n% ok\n"), "application/pdf")},
    )
    assert ready.status_code == 200, ready.text
    body = ready.json()
    assert body["status"] == "report_ready"
    assert body["reportSynced"] is True
    assert body["sourceVerified"] is True
    assert body["reportRecordId"] is not None

    with testing_session() as db:
        doc = db.query(MedicalDocument).filter(MedicalDocument.id == body["reportRecordId"]).first()
        assert doc is not None and doc.category == "Lab Report" and doc.source_type == "VERIFIED_LAB_ARTIFACT"
        process_outbox_batch(db)

    # Re-releasing with same Idempotency-Key does not duplicate record
    client.post(
        f"/api/v1/diagnostics/bookings/{bid}/release-report",
        headers=rel_h,
        data={"expectedVersion": "4", "specimenRef": "SPC-10", "accessionNumber": "ACC-10", "evidenceRef": "ev:r"},
        files={"file": ("report.pdf", io.BytesIO(b"%PDF-1.4\n% ok\n"), "application/pdf")},
    )
    with testing_session() as db:
        assert db.query(MedicalDocument).filter(MedicalDocument.category == "Lab Report").count() == 1

    # 4. Recovery plan create + toggle item + RBAC 403
    plan_res = client.post(
        "/api/v1/recovery-plans",
        headers=headers,
        json={
            "patientName": "Eleanor Vance",
            "templateKey": "cardiac_bp",
            "title": "Cardiac Discharge Care",
            "dischargeDate": "2026-12-26",
            "targetDays": 14,
        },
    )
    assert plan_res.status_code == 201
    plan = plan_res.json()
    pid = plan["id"]
    first_item = plan["checklist"][0]["id"]

    toggled = client.patch(
        f"/api/v1/recovery-plans/{pid}/items/{first_item}",
        headers=headers,
        json={"completed": True},
    )
    assert toggled.status_code == 200
    assert toggled.json()["completedCount"] == 1
    assert (
        client.patch(
            f"/api/v1/recovery-plans/{pid}/items/{first_item}",
            headers=other_headers,
            json={"completed": False},
        ).status_code
        == 403
    )


def test_live_opd_queue_rbac_and_doctor_advance(diag_client):
    client, _testing_session = diag_client
    pat_headers = {"Authorization": f"Bearer {_login(client, 'diag.pat@test.local')}"}
    doc_headers = {"Authorization": f"Bearer {_login(client, 'opd.doc@test.local')}"}
    other_headers = {"Authorization": f"Bearer {_login(client, 'diag.other@test.local')}"}

    # Unrelated patient -> 403
    assert client.get("/api/v1/opd-queue/appointment/appt_opd_1", headers=other_headers).status_code == 403

    # Patient reads live queue (#24 vs #18 -> 6 ahead, 36 min wait)
    q = client.get("/api/v1/opd-queue/appointment/appt_opd_1", headers=pat_headers)
    assert q.status_code == 200, q.text
    assert q.json()["tokensAhead"] == 6
    assert q.json()["estimatedWaitMinutes"] == 36

    # Assigned doctor advances token until your_turn
    adv = client.post("/api/v1/opd-queue/appointment/appt_opd_1/advance", headers=doc_headers)
    assert adv.status_code == 200
    assert adv.json()["currentToken"] == 19
    assert adv.json()["tokensAhead"] == 5

    for _ in range(5):
        adv = client.post("/api/v1/opd-queue/appointment/appt_opd_1/advance", headers=doc_headers)
    assert adv.json()["queueStatus"] == "your_turn"
    assert adv.json()["tokensAhead"] == 0


def test_diagnostics_cancel_rules_and_doctor_readonly_catalogs(diag_client):
    client, _testing_session = diag_client
    pat_headers = {"Authorization": f"Bearer {_login(client, 'diag.pat@test.local')}"}
    other_headers = {"Authorization": f"Bearer {_login(client, 'diag.other@test.local')}"}
    doc_headers = {"Authorization": f"Bearer {_login(client, 'opd.doc@test.local')}"}

    # Doctor role has read-only access to all 3 partner/provider/lab catalogs
    assert client.get("/api/v1/pharmacy/partners", headers=doc_headers).status_code == 200
    assert client.get("/api/v1/home-care/providers", headers=doc_headers).status_code == 200
    doc_labs = client.get("/api/v1/diagnostics/labs", headers=doc_headers)
    assert doc_labs.status_code == 200
    lab_id = doc_labs.json()["labs"][0]["id"]

    # Create booking 1 and cancel while still 'booked'
    b1 = client.post(
        "/api/v1/diagnostics/bookings",
        headers=pat_headers,
        json={
            "patientName": "Eleanor Vance",
            "labId": lab_id,
            "bookingType": "home_collection",
            "scheduledDate": "2026-12-28",
            "slotTime": "08:30 AM",
            "collectionAddress": "Plot 42, Jubilee Hills, Hyderabad",
            "tests": [{"code": "HBA1C", "name": "HbA1c", "category": "Diabetes", "fastingRequired": False, "priceInr": 490}],
        },
    )
    assert b1.status_code == 201
    b1_id = b1.json()["id"]

    # Wrong owner gets 403
    assert client.post(f"/api/v1/diagnostics/bookings/{b1_id}/cancel", headers=other_headers).status_code == 403

    # Owner cancels while booked -> 200
    c1 = client.post(f"/api/v1/diagnostics/bookings/{b1_id}/cancel", headers=pat_headers)
    assert c1.status_code == 200
    assert c1.json()["status"] == "cancelled"

    # Create booking 2, advance via authorized lab staff to sample_collected, verify cancel returns 409
    import uuid
    adm_h = {"Authorization": f"Bearer {_login(client, 'opd.adm@test.local')}"}
    lab_tok = _login(client, "opd.lab@test.local")
    tenant_id = default_facility_tenant("LAB", lab_id)
    client.post(
        "/api/v1/admin/facility-assignments",
        headers=adm_h,
        json={
            "userId": "u_lab_opd", "facilityType": "LAB", "facilityId": lab_id, "tenantId": tenant_id,
            "capabilities": ["LAB_ACCEPT", "LAB_ASSIGN_TECH", "LAB_COLLECT", "LAB_PROCESS", "LAB_RELEASE"],
            "verificationEvidenceRef": "ev:diag-cancel", "credentialVerified": True,
        },
    )
    b2 = client.post(
        "/api/v1/diagnostics/bookings",
        headers=pat_headers,
        json={
            "patientName": "Eleanor Vance",
            "labId": lab_id,
            "bookingType": "home_collection",
            "scheduledDate": "2026-12-28",
            "slotTime": "10:00 AM",
            "collectionAddress": "Plot 42, Jubilee Hills, Hyderabad",
            "tests": [{"code": "CBC", "name": "Complete Blood Count", "category": "General", "fastingRequired": False, "priceInr": 320}],
        },
    )
    assert b2.status_code == 201
    b2_id = b2.json()["id"]
    b2_otp = b2.json()["verificationOtp"]
    def lh():
        return {"Authorization": f"Bearer {lab_tok}", "X-Tenant-Id": tenant_id, "Idempotency-Key": str(uuid.uuid4()), "X-Correlation-Id": str(uuid.uuid4())}
    assert client.post(f"/api/v1/diagnostics/bookings/{b2_id}/accept-assign", headers=lh(), json={"expectedVersion": 1, "technicianName": "Tech", "evidenceRef": "ev:a"}).status_code == 200
    assert client.post(f"/api/v1/diagnostics/bookings/{b2_id}/collect-sample", headers=lh(), json={"expectedVersion": 2, "verificationOtp": b2_otp, "specimenRef": "SPC-20", "accessionNumber": "ACC-20", "evidenceRef": "ev:c"}).status_code == 200
    c2 = client.post(f"/api/v1/diagnostics/bookings/{b2_id}/cancel", headers=pat_headers)
    assert c2.status_code == 409
