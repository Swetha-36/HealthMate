"""Backend API tests for Connected Pharmacy Refill & Live Order Tracking."""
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
from app.models.domain import Patient, User
from app.services.care_workflow_core import default_facility_tenant


@pytest.fixture()
def pharmacy_client():
    fd, db_path = tempfile.mkstemp(suffix="_pharmacy_test.sqlite")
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
        db.add(
            User(
                id="u_rx_1",
                email="eleanor.rx@test.local",
                password_hash=pw,
                role="PATIENT",
                full_name="Eleanor Vance",
                linked_patient_id="p_rx_1",
                active=True,
            )
        )
        db.add(
            User(
                id="u_rx_2",
                email="other.rx@test.local",
                password_hash=pw,
                role="PATIENT",
                full_name="Second Patient",
                linked_patient_id="p_rx_2",
                active=True,
            )
        )
        db.add(User(id="u_rx_staff", email="staff.rx@test.local", password_hash=pw, role="PHARMACY_STAFF", full_name="Rx Staff", linked_provider_id="sp_rx_1", active=True))
        db.add(User(id="u_rx_adm", email="adm.rx@test.local", password_hash=pw, role="SUPER_ADMIN", full_name="Admin", active=True))
        from app.models.ecosystem import ServiceProvider
        db.add(ServiceProvider(id="sp_rx_1", user_id="u_rx_staff", provider_type="PHARMACY", display_name="Apollo", organization_name="Apollo", qualifications="RPh", license_number="LIC-1", verification_status="Verified", phone="000", city="Hyderabad", area="JH", address="Addr", latitude=17.4, longitude=78.4, operating_hours="24x7", available=True))
        db.flush()
        db.add(
            Patient(
                id="p_rx_1",
                user_id="u_rx_1",
                full_name="Eleanor Vance",
                email="eleanor.rx@test.local",
                gender="Female",
                phone="+91 98480 00101",
            )
        )
        db.add(
            Patient(
                id="p_rx_2",
                user_id="u_rx_2",
                full_name="Second Patient",
                email="other.rx@test.local",
                gender="Male",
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


def test_pharmacy_full_lifecycle_rx_gate_restock_invoice_and_rbac(pharmacy_client):
    client, testing_session = pharmacy_client
    headers = {"Authorization": f"Bearer {_login(client, 'eleanor.rx@test.local')}"}
    other_headers = {"Authorization": f"Bearer {_login(client, 'other.rx@test.local')}"}

    # 1. Create a low-stock prescription medicine (4 pills left, threshold 5)
    med_res = client.post(
        "/api/v1/medicines",
        headers=headers,
        json={
            "name": "Metformin HCl",
            "category": "Diabetes",
            "dosage": "500mg",
            "type": "Tablet",
            "frequency": "Twice daily",
            "timings": ["08:00", "20:00"],
            "foodInstruction": "After food",
            "pillsRemaining": 4,
            "refillThreshold": 5,
        },
    )
    assert med_res.status_code in (200, 201), med_res.text
    med_data = med_res.json().get("medicine", med_res.json())
    med_id = med_data["id"]

    # 2. Refill suggestions flags Metformin as lowStock + critical (4 / 2 = 2 days left)
    sugg = client.get("/api/v1/pharmacy/refill-suggestions", headers=headers)
    assert sugg.status_code == 200, sugg.text
    sugg_body = sugg.json()
    assert sugg_body["totalLowStock"] == 1
    assert sugg_body["criticalCount"] == 1
    assert sugg_body["items"][0]["medicineId"] == med_id
    assert sugg_body["items"][0]["estimatedDaysLeft"] == 2

    # 3. Partners endpoint seeds 5 licensed Hyderabad pharmacies
    partners_res = client.get(
        "/api/v1/pharmacy/partners?city=Hyderabad&items=Metformin%20HCl",
        headers=headers,
    )
    assert partners_res.status_code == 200, partners_res.text
    partners = partners_res.json()["partners"]
    assert len(partners) == 5
    partner_id = partners[0]["id"]
    assert partners[0]["licenseNumber"].startswith("TG-HYD-")

    # 4. Rx medicine WITHOUT prescription or callback -> HTTP 422
    blocked = client.post(
        "/api/v1/pharmacy/orders",
        headers=headers,
        json={
            "patientScope": "self",
            "recipientName": "Eleanor Vance",
            "deliveryCity": "Hyderabad",
            "deliveryAddress": "Plot 42, Jubilee Hills, Hyderabad",
            "recipientPhone": "+91 98480 00101",
            "pharmacyId": partner_id,
            "pharmacistCallbackRequested": False,
            "paymentMethod": "upi",
            "items": [
                {
                    "medicineId": med_id,
                    "medicineName": "Metformin HCl",
                    "dosage": "500mg",
                    "rxRequired": True,
                    "packQuantity": 2,
                    "unitsPerPack": 15,
                }
            ],
        },
    )
    assert blocked.status_code == 422, blocked.text

    # 5. Place order with pharmacist callback + recurring 5% discount -> HTTP 201
    created = client.post(
        "/api/v1/pharmacy/orders",
        headers=headers,
        json={
            "patientScope": "self",
            "recipientName": "Eleanor Vance",
            "deliveryCity": "Hyderabad",
            "deliveryAddress": "Plot 42, Jubilee Hills, Hyderabad",
            "recipientPhone": "+91 98480 00101",
            "pharmacyId": partner_id,
            "pharmacistCallbackRequested": True,
            "paymentMethod": "upi",
            "isRecurring": True,
            "recurringIntervalDays": 30,
            "items": [
                {
                    "medicineId": med_id,
                    "medicineName": "Metformin HCl",
                    "dosage": "500mg",
                    "rxRequired": True,
                    "packQuantity": 2,
                    "unitsPerPack": 15,
                }
            ],
        },
    )
    assert created.status_code == 201, created.text
    order = created.json()
    order_id = order["id"]
    assert order["status"] == "placed"
    assert order["discountInr"] > 0
    assert order["stockRestocked"] is False

    # 6. Ownership RBAC: another patient cannot read/advance/cancel this order
    assert client.get(f"/api/v1/pharmacy/orders/{order_id}", headers=other_headers).status_code == 403
    assert (
        client.post(f"/api/v1/pharmacy/orders/{order_id}/advance-status", headers=other_headers).status_code
        == 403
    )
    assert client.post(f"/api/v1/pharmacy/orders/{order_id}/cancel", headers=other_headers).status_code == 403

    # 7. Patient advance MUST return 403; authorized pharmacy staff fulfills verified delivery.
    import uuid

    from app.tasks.care_workflows import process_outbox_batch
    assert client.post(f"/api/v1/pharmacy/orders/{order_id}/advance-status", headers=headers).status_code == 403

    adm_h = {"Authorization": f"Bearer {_login(client, 'adm.rx@test.local')}"}
    staff_tok = _login(client, "staff.rx@test.local")
    tenant_id = default_facility_tenant("PHARMACY", partner_id)
    assert client.post(
        "/api/v1/admin/facility-assignments",
        headers=adm_h,
        json={
            "userId": "u_rx_staff", "facilityType": "PHARMACY", "facilityId": partner_id, "tenantId": tenant_id,
            "capabilities": ["PHARMACY_VERIFY", "PHARMACY_PACK", "PHARMACY_DISPATCH", "PHARMACY_DELIVER", "PHARMACY_REJECT"],
            "verificationEvidenceRef": "ev:rx-test", "credentialVerified": True,
        },
    ).status_code == 201
    def sh():
        return {"Authorization": f"Bearer {staff_tok}", "X-Tenant-Id": tenant_id, "Idempotency-Key": str(uuid.uuid4()), "X-Correlation-Id": str(uuid.uuid4())}

    assert client.post(f"/api/v1/pharmacy/orders/{order_id}/verify", headers=sh(), json={"expectedVersion": 1, "evidenceRef": "ev:v"}).status_code == 200
    assert client.post(f"/api/v1/pharmacy/orders/{order_id}/pack", headers=sh(), json={"expectedVersion": 2, "evidenceRef": "ev:pk"}).status_code == 200
    assert client.post(f"/api/v1/pharmacy/orders/{order_id}/dispatch", headers=sh(), json={"expectedVersion": 3, "evidenceRef": "ev:ds", "courierName": "Test Courier"}).status_code == 200

    # Cannot cancel once packed/out_for_delivery -> 409 Conflict
    cancel_late = client.post(f"/api/v1/pharmacy/orders/{order_id}/cancel", headers=headers)
    assert cancel_late.status_code == 409, cancel_late.text

    # Deliver via verified adapter fixture -> outbox worker applies 4 + (2 * 15) = 34 once!
    dlv_ev = f"dlv_{uuid.uuid4().hex[:8]}"
    delivered = client.post(
        f"/api/v1/pharmacy/orders/{order_id}/deliver",
        headers=sh(),
        json={"expectedVersion": 4, "deliveryEventId": dlv_ev, "evidenceRef": "ev:pod"},
    )
    assert delivered.status_code == 200, delivered.text
    assert delivered.json()["status"] == "delivered"
    assert delivered.json()["invoiceAvailable"] is False  # No unverified fake invoice!

    with testing_session() as db:
        assert process_outbox_batch(db)["processed"] == 1
        assert process_outbox_batch(db)["processed"] == 0

    # Repeated callback MUST be idempotent (never double-restocks)
    client.post(
        f"/api/v1/pharmacy/orders/{order_id}/deliver",
        headers=sh(),
        json={"expectedVersion": 4, "deliveryEventId": dlv_ev, "evidenceRef": "ev:pod"},
    )
    med_check = client.get(f"/api/v1/medicines/{med_id}", headers=headers)
    assert med_check.status_code == 200
    med_after = med_check.json().get("medicine", med_check.json())
    assert med_after["pillsRemaining"] == 34


def test_pharmacy_cancel_allowed_while_placed_and_otc_needs_no_rx(pharmacy_client):
    client, _testing_session = pharmacy_client
    headers = {"Authorization": f"Bearer {_login(client, 'eleanor.rx@test.local')}"}

    partners = client.get("/api/v1/pharmacy/partners", headers=headers).json()["partners"]
    created = client.post(
        "/api/v1/pharmacy/orders",
        headers=headers,
        json={
            "patientScope": "self",
            "recipientName": "Eleanor Vance",
            "deliveryCity": "Hyderabad",
            "deliveryAddress": "Road 12, Banjara Hills, Hyderabad",
            "recipientPhone": "+91 98480 00101",
            "pharmacyId": partners[0]["id"],
            "paymentMethod": "cod",
            "items": [
                {
                    "medicineName": "Dolo 650",
                    "dosage": "650mg",
                    "rxRequired": False,
                    "packQuantity": 1,
                    "unitsPerPack": 15,
                }
            ],
        },
    )
    assert created.status_code == 201, created.text
    order_id = created.json()["id"]

    cancelled = client.post(f"/api/v1/pharmacy/orders/{order_id}/cancel", headers=headers)
    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json()["status"] == "cancelled"
