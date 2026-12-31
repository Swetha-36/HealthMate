"""Automated tests for MedMini Phase 1: modular .md KB, ₹0 local_md chat, safety, and TTS cache."""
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
from app.services import medmini_tts_service
from scripts.seed_and_migrate import seed_baseline_catalog


@pytest.fixture()
def medmini_client(tmp_path: Path, monkeypatch) -> Generator[TestClient, None, None]:
    db_path = tmp_path / "test_medmini_phase1.sqlite"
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

    # Isolate TTS disk cache & RAM cache in tmp_path
    monkeypatch.setattr(medmini_tts_service, "DISK_CACHE_DIR", tmp_path / "tts_cache")
    medmini_tts_service.clear_tts_ram_cache()

    def override_get_db():
        with TestingSession() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as client:
            yield client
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


def test_kb_index_returns_index_and_all_7_modules(medmini_client: TestClient):
    res = medmini_client.get("/api/v1/medmini/kb-index")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["indexFile"] == "INDEX.md"
    assert body["moduleCount"] == 8
    assert len(body["modules"]) == 8
    filenames = {m["filename"] for m in body["modules"]}
    assert filenames == {
        "home_dashboard.md",
        "multi_system_doctors.md",
        "pharmacy_refills.md",
        "home_care.md",
        "diagnostics_recovery.md",
        "emergency_sos.md",
        "family_hub.md",
        "newborn_screening.md",
    }
    assert "public" in (res.headers.get("cache-control") or "")
    assert res.headers.get("etag")


def test_medmini_chat_local_md_safety_and_tour_suggestion(medmini_client: TestClient, monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    headers = _patient_headers(medmini_client)

    # Tutorial query for Ayurveda returns local_md + suggestedTourId + no-store
    res = medmini_client.post(
        "/api/v1/medmini/chat",
        headers=headers,
        json={"query": "Show me how to book an Ayurveda doctor", "screen": "Home", "language": "en-IN"},
    )
    assert res.status_code == 200, res.text
    assert res.headers.get("cache-control") == "no-store"
    body = res.json()
    assert body["source"] == "local_md"
    assert body["suggestedTourId"] == "Appointments"
    assert "multi_system_doctors.md" in body["kbSources"]
    assert "Allopathy ER" in body["reply"]
    assert body["voiceScript"]

    # Red-flag emergency escalates deterministically to Emergency SOS
    er_res = medmini_client.post(
        "/api/v1/medmini/chat",
        headers=headers,
        json={"query": "I have severe chest pain right now", "screen": "Home"},
    )
    assert er_res.status_code == 200
    assert er_res.headers.get("cache-control") == "no-store"
    er_body = er_res.json()
    assert "Emergency SOS" in er_body["reply"]
    assert "emergency_sos.md" in er_body["kbSources"]
    assert er_body["suggestedAction"]["type"] == "OPEN_EMERGENCY_CARD"

    # Unauthenticated call rejected
    unauth = medmini_client.post("/api/v1/medmini/chat", json={"query": "Hello"})
    assert unauth.status_code == 401


def test_medmini_tts_validation_consent_and_no_persistent_audio(medmini_client: TestClient, monkeypatch):
    # 0. Unauthenticated TTS rejected with 401
    unauth = medmini_client.post("/api/v1/medmini/tts", json={"text": "Welcome", "language": "en-IN"})
    assert unauth.status_code == 401

    headers = _patient_headers(medmini_client)

    # 1. Validation rejects >500 char text with 422
    too_long = medmini_client.post("/api/v1/medmini/tts", headers=headers, json={"text": "a" * 501})
    assert too_long.status_code == 422

    # 2. Local mode returns graceful 200 fallbackToLocal (never 500)
    monkeypatch.setattr(get_settings(), "medmini_tts_provider", "local")
    local_res = medmini_client.post(
        "/api/v1/medmini/tts",
        headers=headers,
        json={"text": "Welcome to HealthMate", "language": "en-IN"},
    )
    assert local_res.status_code == 200
    assert local_res.json() == {"fallbackToLocal": True, "provider": "local"}

    # Explicit authorization is required for each processor. No cross-user audio cache.
    calls = {"count": 0}

    async def fake_edge(text: str, language: str):
        calls["count"] += 1
        return b"ID3-FAKE-MP3-BYTES"

    monkeypatch.setattr(get_settings(), "medmini_tts_provider", "edge")
    monkeypatch.setattr(medmini_tts_service, "_synthesize_edge", fake_edge)

    monkeypatch.setattr(get_settings(),"approved_processors","edge")
    endpoint="/api/v1/medmini/tts"
    assert medmini_client.post(endpoint,headers=headers,json={"text":"Stay local"}).json()["fallbackToLocal"]
    choices=medmini_client.get("/api/v1/privacy/consents",headers=headers).json()["choices"]
    notice=next(x["notice"] for x in choices if x["purpose"]=="voice")
    assert medmini_client.put("/api/v1/privacy/consents/voice",headers=headers,json={"notice":notice,"version":0,"granted":True}).status_code==200
    first = medmini_client.post(
        "/api/v1/medmini/tts",
        headers=headers,
        json={"text": "Step **1**: Tap here!", "language": "en-IN"},
    )
    assert first.status_code == 200
    assert first.headers.get("content-type", "").startswith("audio/mpeg")
    assert first.headers.get("x-medmini-tts-cache") == "MISS"
    assert first.headers.get("cache-control") == "no-store"
    assert first.content == b"ID3-FAKE-MP3-BYTES"

    second = medmini_client.post(
        "/api/v1/medmini/tts",
        headers=headers,
        json={"text": "Step 1: Tap here!", "language": "en-IN"},
    )
    assert second.status_code == 200
    assert second.headers.get("x-medmini-tts-cache") == "MISS"
    assert second.content == b"ID3-FAKE-MP3-BYTES"
    assert calls["count"] == 2
    assert not list(medmini_tts_service.DISK_CACHE_DIR.glob("*.mp3"))
    assert medmini_client.put("/api/v1/privacy/consents/voice",headers=headers,json={"notice":notice,"version":1,"granted":False}).status_code==200
    assert medmini_client.post(endpoint,headers=headers,json={"text":"Stay local"}).json()["fallbackToLocal"]
    assert calls["count"]==2
