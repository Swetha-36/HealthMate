"""Backend pytest suite for Healthcare Services, Blood Availability, Caretakers, Ambulance Bookings, and Admin RBAC."""
from pathlib import Path
from typing import Generator

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.db.base import Base
import app.models.domain  # noqa: F401
from app.db.session import get_db
from app.main import app
from scripts.seed_and_migrate import seed_baseline_catalog, seed_ecosystem_catalog


@pytest.fixture()
def eco_client(tmp_path: Path) -> Generator[tuple[TestClient, sessionmaker], None, None]:
    db_path = tmp_path / "test_eco.sqlite"
    test_engine = create_engine(
        f"sqlite:///{db_path}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    Base.metadata.create_all(bind=test_engine)
    TestingSessionLocal = sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)

    with TestingSessionLocal() as db:
        seed_baseline_catalog(db)
        seed_ecosystem_catalog(db)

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


def _login(tc: TestClient, email: str) -> str:
    pw = get_settings().dev_seed_password
    res = tc.post("/api/v1/auth/login", json={"email": email, "password": pw})
    assert res.status_code == 200, res.text
    return res.json()["token"]


def test_services_directory_and_prescription_enforcement(eco_client):
    tc, _ = eco_client
    patient_tok = _login(tc, "eleanor.vance@mediconnect.demo")
    nurse_tok = _login(tc, "nurse@mediconnect.demo")

    cat_res = tc.get("/api/v1/services/categories")
    assert cat_res.status_code == 200
    assert len(cat_res.json()["categories"]) == 14

    # IV therapy requires prescription
    no_rx = tc.post(
        "/api/v1/services/bookings",
        headers={"Authorization": f"Bearer {patient_tok}"},
        json={
            "serviceId": "srv_iv_1",
            "scheduledDate": "2026-12-24",
            "scheduledTime": "10:00",
            "serviceAddress": "418 Maplewood Terrace",
        },
    )
    assert no_rx.status_code == 400

    with_rx = tc.post(
        "/api/v1/services/bookings",
        headers={"Authorization": f"Bearer {patient_tok}"},
        json={
            "serviceId": "srv_iv_1",
            "scheduledDate": "2026-12-24",
            "scheduledTime": "10:00",
            "serviceAddress": "418 Maplewood Terrace",
            "prescriptionReference": "RX-2026-8812",
        },
    )
    assert with_rx.status_code == 201
    bid = with_rx.json()["booking"]["id"]

    # Nurse portal sees and confirms booking
    portal = tc.get("/api/v1/providers/portal/me", headers={"Authorization": f"Bearer {nurse_tok}"})
    assert portal.status_code == 200
    assert any(b["id"] == bid for b in portal.json()["bookings"])

    conf = tc.post(f"/api/v1/providers/bookings/{bid}/confirm", headers={"Authorization": f"Bearer {nurse_tok}"})
    assert conf.status_code == 200
    assert conf.json()["booking"]["status"] == "Confirmed"


def test_blood_availability_verified_inventory_and_requests(eco_client):
    tc, _ = eco_client
    patient_tok = _login(tc, "eleanor.vance@mediconnect.demo")
    bb_tok = _login(tc, "bloodbank@mediconnect.demo")

    search = tc.get("/api/v1/blood/search", params={"bloodGroup": "O+", "lat": 39.8, "lng": -89.64, "radiusKm": 20})
    assert search.status_code == 200
    facilities = search.json()["facilities"]
    assert len(facilities) >= 1
    assert facilities[0]["verified"] is True

    # Blood bank updates inventory
    inv_res = tc.put(
        "/api/v1/blood/banks/bb_st_jude/inventory",
        headers={"Authorization": f"Bearer {bb_tok}"},
        json={"bloodGroup": "O+", "component": "Packed Red Blood Cells", "unitsAvailable": 19, "availabilityStatus": "ConfirmedAvailable"},
    )
    assert inv_res.status_code == 200

    # Patient submits request & blood bank responds
    req_res = tc.post(
        "/api/v1/blood/requests",
        headers={"Authorization": f"Bearer {patient_tok}"},
        json={
            "patientName": "Eleanor Vance",
            "bloodGroup": "O+",
            "component": "Packed Red Blood Cells",
            "quantityUnits": 2,
            "hospitalName": "St. Jude Regional Medical Center",
            "locationText": "Downtown Springfield",
            "urgency": "Emergency",
            "contactPhone": "+1 555 392 4812",
            "targetBloodBankId": "bb_st_jude",
        },
    )
    assert req_res.status_code == 201
    req_id = req_res.json()["request"]["id"]

    upd = tc.patch(
        f"/api/v1/blood/requests/{req_id}/status",
        headers={"Authorization": f"Bearer {bb_tok}"},
        json={"status": "AvailabilityConfirmed", "note": "2 units reserved pending cross-match."},
    )
    assert upd.status_code == 200
    assert upd.json()["request"]["status"] == "AvailabilityConfirmed"


def test_caretaker_workflow_and_non_clinical_scope(eco_client):
    tc, _ = eco_client
    patient_tok = _login(tc, "eleanor.vance@mediconnect.demo")
    ct_tok = _login(tc, "caretaker@mediconnect.demo")

    list_res = tc.get("/api/v1/caretakers", params={"category": "Elderly Caretakers"})
    assert list_res.status_code == 200
    ct = list_res.json()["caretakers"][0]
    assert ct["isClinical"] is False

    book = tc.post(
        "/api/v1/caretakers/bookings",
        headers={"Authorization": f"Bearer {patient_tok}"},
        json={
            "caretakerId": ct["id"],
            "category": "Elderly Caretakers",
            "arrangement": "Daily",
            "bookingDate": "2026-12-25",
            "startTime": "09:00",
            "durationLabel": "8 hours",
            "serviceAddress": "418 Maplewood Terrace",
        },
    )
    assert book.status_code == 201
    bid = book.json()["booking"]["id"]

    for action in ("accept", "check-in", "check-out"):
        r = tc.post(f"/api/v1/caretakers/bookings/{bid}/{action}", headers={"Authorization": f"Bearer {ct_tok}"})
        assert r.status_code == 200


def test_ambulance_booking_acceptance_and_admin_rbac(eco_client):
    tc, _ = eco_client
    patient_tok = _login(tc, "eleanor.vance@mediconnect.demo")
    fin_tok = _login(tc, "financeadmin@mediconnect.demo")
    verif_tok = _login(tc, "verifyadmin@mediconnect.demo")
    super_tok = _login(tc, "superadmin@mediconnect.demo")

    # Ambulance booking starts as Requested with dispatchedConfirmed=False
    amb_book = tc.post(
        "/api/v1/ambulance-bookings",
        headers={"Authorization": f"Bearer {patient_tok}"},
        json={
            "ambulanceType": "ICU Ambulance",
            "pickupAddress": "418 Maplewood Terrace",
            "destinationAddress": "St. Jude Regional Medical Center",
            "scheduledAt": "2026-12-24 14:00",
            "contactPhone": "+1 555 392 4812",
        },
    )
    assert amb_book.status_code == 201
    assert amb_book.json()["booking"]["dispatchedConfirmed"] is False

    # Finance Admin can view payments, cannot access user management
    assert tc.get("/api/v1/admin/payments", headers={"Authorization": f"Bearer {fin_tok}"}).status_code == 200
    assert tc.get("/api/v1/admin/users", headers={"Authorization": f"Bearer {fin_tok}"}).status_code == 403

    # Verification Admin can verify facilities, Super Admin can inspect overview
    assert tc.get("/api/v1/admin/verifications", headers={"Authorization": f"Bearer {verif_tok}"}).status_code == 200
    assert tc.get("/api/v1/admin/overview", headers={"Authorization": f"Bearer {super_tok}"}).status_code == 200
