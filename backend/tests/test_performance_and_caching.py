"""Automated tests for GZip compression, selective public-catalog ETag, PHI no-store, and N+1 batching."""
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.domain import Appointment, Doctor, Hospital, Patient
from scripts.seed_and_migrate import seed_baseline_catalog


@pytest.fixture()
def perf_client(tmp_path: Path) -> Generator[tuple[TestClient, sessionmaker, object], None, None]:
    db_path = tmp_path / "test_perf_caching.sqlite"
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
            yield client, TestingSession, test_engine
    finally:
        app.dependency_overrides.pop(get_db, None)
        test_engine.dispose()


def _patient_headers(client: TestClient) -> dict[str, str]:
    pw = get_settings().dev_seed_password
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "eleanor.vance@mediconnect.demo", "password": pw},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_public_catalog_etag_cache_control_304_and_gzip(perf_client):
    client, _, _ = perf_client

    for path in (
        "/api/v1/medical-systems",
        "/api/v1/taxonomy/domains",
        "/api/v1/services/categories",
        "/api/v1/childcare/vaccines",
    ):
        res = client.get(path, headers={"Accept-Encoding": "gzip"})
        assert res.status_code == 200, f"{path}: {res.text}"
        assert res.headers.get("cache-control") == "public, max-age=60, stale-while-revalidate=300"
        etag = res.headers.get("etag")
        assert etag and etag.startswith('W/"') and etag.endswith('"')
        assert "accept-encoding" in (res.headers.get("vary") or "").lower()
        assert res.headers.get("x-request-id")
        assert res.headers.get("x-content-type-options") == "nosniff"
        if len(res.content) >= 500:
            assert res.headers.get("content-encoding") == "gzip"

        revalidated = client.get(path, headers={"If-None-Match": etag, "Accept-Encoding": "gzip"})
        assert revalidated.status_code == 304
        assert revalidated.content == b""
        assert revalidated.headers.get("etag") == etag
        assert revalidated.headers.get("cache-control") == "public, max-age=60, stale-while-revalidate=300"
        assert revalidated.headers.get("x-request-id")
        assert revalidated.headers.get("x-content-type-options") == "nosniff"


def test_public_catalog_etag_matches_identity_and_gzip_and_304_clean(perf_client):
    client, _, _ = perf_client
    path = "/api/v1/medical-systems"

    res_identity = client.get(path, headers={"Accept-Encoding": "identity"})
    res_gzip = client.get(path, headers={"Accept-Encoding": "gzip"})

    assert res_identity.status_code == 200
    assert res_gzip.status_code == 200
    assert res_identity.headers.get("content-encoding") is None
    assert len(res_identity.content) >= 500
    assert res_gzip.headers.get("content-encoding") == "gzip"

    etag_identity = res_identity.headers.get("etag")
    etag_gzip = res_gzip.headers.get("etag")
    assert etag_identity and etag_identity.startswith('W/"') and etag_identity.endswith('"')
    assert etag_identity == etag_gzip

    for encoding in ("identity", "gzip"):
        not_mod = client.get(
            path,
            headers={"Accept-Encoding": encoding, "If-None-Match": etag_identity},
        )
        assert not_mod.status_code == 304
        assert not_mod.content == b""
        assert not_mod.headers.get("etag") == etag_identity
        assert not_mod.headers.get("cache-control") == "public, max-age=60, stale-while-revalidate=300"
        cl = not_mod.headers.get("content-length")
        assert cl is None or cl == "0"


def test_phi_routes_strictly_no_store_and_no_etag(perf_client):
    client, _, _ = perf_client
    headers = _patient_headers(client)

    for path in ("/api/v1/appointments", "/api/v1/patients/me", "/api/v1/medicines"):
        res = client.get(path, headers=headers)
        assert res.status_code == 200, f"{path}: {res.text}"
        assert res.headers.get("cache-control") == "no-store"
        assert "etag" not in {k.lower() for k in res.headers.keys()}


def test_list_appointments_constant_query_count_no_n_plus_one(perf_client):
    client, SessionLocal, test_engine = perf_client
    headers = _patient_headers(client)

    with SessionLocal() as db:
        pat = db.query(Patient).filter(Patient.id == "patient_primary").first()
        doctors = db.query(Doctor).order_by(Doctor.id.asc()).all()
        hospitals = db.query(Hospital).order_by(Hospital.id.asc()).all()
        assert pat is not None and len(doctors) >= 5 and len(hospitals) >= 3

        # Seed first batch of 2 appointments
        for idx in range(2):
            doc = doctors[idx % len(doctors)]
            hosp = hospitals[idx % len(hospitals)]
            db.add(
                Appointment(
                    id=f"appt_perf_{idx}",
                    booking_code=f"MC-PERF-{idx:02d}",
                    patient_id=pat.id,
                    patient_name=pat.full_name,
                    doctor_id=doc.id,
                    hospital_id=hosp.id,
                    consultation_type="In-Person",
                    appointment_date="2026-12-28",
                    appointment_time=f"{9 + idx:02d}:00",
                    reason="Routine follow-up",
                    status="Upcoming",
                    fee=500.0,
                    payment_status="Paid",
                )
            )
        db.commit()

    def count_queries_for_list() -> tuple[int, int]:
        statements: list[str] = []

        def before_cursor_execute(_conn, _cursor, statement, _parameters, _context, _executemany):
            if statement.lstrip().upper().startswith("SELECT"):
                statements.append(statement)

        event.listen(test_engine, "before_cursor_execute", before_cursor_execute)
        try:
            res = client.get("/api/v1/appointments", headers=headers)
            assert res.status_code == 200, res.text
            return len(statements), len(res.json()["appointments"])
        finally:
            event.remove(test_engine, "before_cursor_execute", before_cursor_execute)

    q_count_small, appt_count_small = count_queries_for_list()
    assert appt_count_small == 2

    # Add 10 more appointments across multiple distinct doctors & hospitals (total = 12)
    with SessionLocal() as db:
        pat = db.query(Patient).filter(Patient.id == "patient_primary").first()
        doctors = db.query(Doctor).order_by(Doctor.id.asc()).all()
        hospitals = db.query(Hospital).order_by(Hospital.id.asc()).all()
        for idx in range(2, 12):
            doc = doctors[idx % len(doctors)]
            hosp = hospitals[idx % len(hospitals)]
            db.add(
                Appointment(
                    id=f"appt_perf_{idx}",
                    booking_code=f"MC-PERF-{idx:02d}",
                    patient_id=pat.id,
                    patient_name=pat.full_name,
                    doctor_id=doc.id,
                    hospital_id=hosp.id,
                    consultation_type="Video" if idx % 2 else "In-Person",
                    appointment_date="2026-12-29",
                    appointment_time=f"{8 + (idx % 10):02d}:30",
                    reason="Batch check",
                    status="Upcoming",
                    fee=600.0,
                    payment_status="Paid",
                )
            )
        db.commit()

    q_count_large, appt_count_large = count_queries_for_list()
    assert appt_count_large == 12
    assert q_count_large == q_count_small, (
        f"Expected constant query count with batched hydrate_appointments, "
        f"got {q_count_small} (2 appts) vs {q_count_large} (12 appts)"
    )
