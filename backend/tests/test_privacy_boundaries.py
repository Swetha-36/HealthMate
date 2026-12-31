"""Negative role matrix. Test real routing and authorization, with synthetic identity and no database."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, UserRole, get_current_user
from app.db.session import get_db
from app.main import app

PATIENT = """
GET /privacy/consents
PUT /privacy/consents/voice
GET /privacy/access-history
GET /privacy/requests
POST /privacy/requests
DELETE /privacy/authorities/example
GET /blood/donors
POST /blood/donors
POST /medmini/chat
POST /medmini/tts
GET /family/members
POST /family/members
PUT /family/members/example
PUT /family/permissions/example
DELETE /family/members/example
GET /family/alerts
PUT /medicines/example
POST /medicines/example/refill
POST /medicines/example/discontinue
DELETE /medicines/example
POST /medicines/example/doses
POST /medical-documents
POST /medical-documents/upload
DELETE /medical-documents/example
""".strip().splitlines()
DESIGNATED = """
GET /privacy/operations/requests
GET /privacy/operations/requests/example
PATCH /privacy/operations/requests/example
PUT /privacy/operations/requests/example/hold
POST /privacy/operations/requests/example/verify
POST /privacy/operations/incidents
GET /privacy/operations/incidents
POST /privacy/operations/incidents/example/receipts
""".strip().splitlines()


@pytest.mark.parametrize(
    "route,role",
    [
        (route, role)
        for route in PATIENT + DESIGNATED
        for role in [None, *UserRole]
        if route in DESIGNATED or role != UserRole.PATIENT
    ],
)
def test_reject_before_data_access(route, role, monkeypatch):
    method, path = route.split()
    monkeypatch.setattr(get_settings(), "privacy_officers", "designated-other")
    monkeypatch.setitem(app.dependency_overrides, get_db, lambda: object())
    if role:
        principal = AuthPrincipal(
            sub="matrix", role=role, email="test@example.invalid", full_name="Synthetic"
        )
        monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: principal)
    client = TestClient(app)
    try:
        result = client.request(method, "/api/v1" + path)
        assert result.status_code == (403 if role else 401)
        assert "no-store" in result.headers["cache-control"]
    finally:
        client.close()


def test_read_across_key_rotation(monkeypatch):
    from app.core.security import decrypt_bytes, decrypt_sensitive_json, encrypt_bytes, encrypt_sensitive_json

    settings = get_settings()
    prior = settings.encryption_key
    blob = encrypt_bytes(b"synthetic")
    receipt = encrypt_sensitive_json({"id": 1})
    monkeypatch.setattr(settings, "encryption_key", "test-only-replacement" * 2)
    monkeypatch.setattr(settings, "previous_keys", [prior])
    assert decrypt_bytes(blob) == b"synthetic"
    assert decrypt_sensitive_json(receipt) == {"id": 1}
    current = encrypt_sensitive_json({"id": 2})
    monkeypatch.setattr(settings, "previous_keys", [])
    assert decrypt_sensitive_json(receipt) is None
    assert decrypt_sensitive_json(current) == {"id": 2}
