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
from app.models.domain import MedicalDocument, Patient, User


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

    # 7. Advance through pharmacist_verified -> packed -> out_for_delivery
    for expected_status in ("pharmacist_verified", "packed", "out_for_delivery"):
        adv = client.post(f"/api/v1/pharmacy/orders/{order_id}/advance-status", headers=headers)
        assert adv.status_code == 200, adv.text
        assert adv.json()["status"] == expected_status

    # Cannot cancel once packed/out_for_delivery -> 409 Conflict
    cancel_late = client.post(f"/api/v1/pharmacy/orders/{order_id}/cancel", headers=headers)
    assert cancel_late.status_code == 409, cancel_late.text

    # Deliver -> auto-restocks 4 + (2 * 15) = 34 pills + creates invoice MedicalDocument
    delivered = client.post(f"/api/v1/pharmacy/orders/{order_id}/advance-status", headers=headers)
    assert delivered.status_code == 200, delivered.text
    d_body = delivered.json()
    assert d_body["status"] == "delivered"
    assert d_body["stockRestocked"] is True
    assert d_body["invoiceRecordId"] is not None
    assert d_body["restockedMedicines"][0]["pillsRemaining"] == 34

    with testing_session() as db:
        inv_doc = db.query(MedicalDocument).filter(MedicalDocument.id == d_body["invoiceRecordId"]).first()
        assert inv_doc is not None
        assert inv_doc.category == "Billing & Invoice"

    # Advancing again MUST be idempotent (never double-restocks)
    again = client.post(f"/api/v1/pharmacy/orders/{order_id}/advance-status", headers=headers)
    assert again.status_code == 200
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
