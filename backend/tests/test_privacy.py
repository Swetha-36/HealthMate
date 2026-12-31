"""Synthetic privacy workflows including negatives across separate principals."""

from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from cryptography.hazmat.primitives.hashes import SHA1
from cryptography.hazmat.primitives.twofactor.totp import TOTP

from app.core.config import get_settings
from app.core.security import encrypt_sensitive_json
from app.models.privacy import Case, Event, StaffFactor

pytest_plugins = ["tests.test_ecosystem_api"]

root = "/api/v1"
base = root + "/privacy"


def login(tc, alias="eleanor.vance", otp=None):
    return tc.post(
        root + "/auth/login",
        json={"email": alias + "@mediconnect.demo", "password": get_settings().dev_seed_password, "otp": otp},
    )


def headers(data):
    return {"Authorization": "Bearer " + data["token"]}


def officer(tc, monkeypatch):
    admin = login(tc, "superadmin").json()
    monkeypatch.setattr(get_settings(), "privacy_officers", admin["user"]["id"])
    return headers(admin)


@pytest.mark.parametrize(
    "staff", ["nurse", "caretaker", "financeadmin", "superadmin", "bloodbank", "supportadmin"]
)
def test_no_implicit_staff_authority(eco_client, staff):
    tc, _ = eco_client
    h = headers(login(tc, staff).json())
    for url in [
        "/emergency",
        "/emergency-requests",
        "/privacy/operations/requests",
        "/privacy/consents",
        "/privacy/requests",
        "/privacy/access-history",
        "/blood/donors",
    ]:
        assert tc.get(root + url, headers=h).status_code == 403, url


def test_consent_versions_and_notice_changes(eco_client, monkeypatch):
    tc, sessions = eco_client
    h = headers(login(tc).json())
    url = base + "/consents"
    response = tc.get(url, headers=h)
    assert response.headers["cache-control"] == "no-store"
    donor = next(x for x in response.json()["choices"] if x["purpose"] == "donor_directory")
    assert not donor["granted"]
    data = {"notice": donor["notice"], "version": 0, "granted": True}
    assert tc.put(url + "/voice", headers=h, json=data).status_code == 409
    assert tc.put(url + "/donor_directory", headers=h, json=data).status_code == 200
    assert tc.put(url + "/donor_directory", headers=h, json=data).status_code == 409
    assert (
        tc.put(url + "/donor_directory", headers=h, json={**data, "version": 1, "granted": False}).status_code
        == 200
    )
    assert tc.get(root + "/blood/donors").status_code == 401
    with sessions() as db:
        assert [e.action for e in db.query(Event).order_by(Event.created_at)] == ["GRANTED", "WITHDRAWN"]


def test_rights_separation_review_and_hold(eco_client, monkeypatch):
    tc, sessions = eco_client
    h = headers(login(tc).json())
    h2 = headers(
        tc.post(
            root + "/auth/register",
            json={
                "email": "other@example.org",
                "fullName": "Other person",
                "password": "Test-Only-12345",
                "role": "PATIENT",
            },
        ).json()
    )
    op = officer(tc, monkeypatch)
    secret = "Synthetic privacy ticket"
    for kind in [
        "access",
        "correction",
        "nomination",
        "revoke_nomination",
        "grievance",
        "export",
        "guardian",
        "withdrawal",
        "erasure",
    ]:
        r = tc.post(base + "/requests", json={"kind": kind, "details": secret}, headers=h)
        assert r.status_code == 201
        if kind == "grievance":
            assert (datetime.fromisoformat(r.json()["due"]) - datetime.now(timezone.utc)).days == 89
    ident = r.json()["id"]
    assert not tc.get(base + "/requests", headers=h2).json()["requests"]
    with sessions() as db:
        assert secret not in db.get(Case, ident).details
    url = base + "/operations/requests/" + ident
    assert tc.get(url, headers=h).status_code == 403
    assert tc.get(url, headers=op).json()["details"]["message"] == secret
    decision = {"status": "FULFILLED", "response": "Reviewed request", "evidenceId": str(uuid4())}
    assert tc.patch(url, headers=op, json=decision).status_code == 409
    assert tc.patch(url, headers=op, json={**decision, "status": "IN_REVIEW"}).status_code == 200
    assert (
        tc.put(url + "/hold", headers=op, json={"active": True, "reference": str(uuid4())}).status_code == 200
    )
    assert tc.patch(url, headers=op, json=decision).status_code == 409
    other = tc.post(base + "/requests", json={"kind": "erasure", "details": secret}, headers=h).json()["id"]
    duplicate = base + "/operations/requests/" + other
    assert tc.patch(duplicate, headers=op, json={**decision, "status": "IN_REVIEW"}).status_code == 200
    assert tc.patch(duplicate, headers=op, json=decision).status_code == 409
    assert tc.patch(url, headers=op, json={**decision, "status": "DENIED"}).status_code == 200


def test_incident_clocks_and_receipts(eco_client, monkeypatch):
    tc, _ = eco_client
    h = officer(tc, monkeypatch)
    url = base + "/operations/incidents"
    start = datetime.now(timezone.utc) - timedelta(hours=7)
    r = tc.post(
        url,
        headers=h,
        json={"reference": str(uuid4()), "discovered": start.isoformat(), "certRequired": True},
    )
    assert r.status_code == 201
    alerts = r.json()["notifications"]
    assert alerts["cert"]["dueNow"] and alerts["board_initial"]["dueNow"] and alerts["individuals"]["dueNow"]
    assert not alerts["detailed"]["dueNow"]
    assert datetime.fromisoformat(alerts["detailed"]["deadline"]) == start + timedelta(hours=72)
    receipt = {"notification": "cert", "evidenceId": str(uuid4())}
    path = url + "/" + r.json()["id"] + "/receipts"
    assert tc.post(path, headers=h, json=receipt).status_code == 200
    assert tc.post(path, headers=h, json=receipt).status_code == 409


def test_refresh_rotation_and_session_revocation(eco_client):
    tc, _ = eco_client
    first = login(tc).json()
    other = login(tc).json()
    url = root + "/auth/refresh"
    payload = {"refreshToken": first["refreshToken"]}
    current = tc.post(url, json=payload).json()
    assert tc.get(root + "/auth/me", headers=headers(current)).status_code == 200
    assert tc.post(url, json=payload).status_code == 401
    assert tc.get(root + "/auth/me", headers=headers(current)).status_code == 401
    assert tc.get(root + "/auth/me", headers=headers(other)).status_code == 200
    assert tc.delete(root + "/auth/sessions/all", headers=headers(other)).status_code == 200
    assert tc.get(root + "/auth/me", headers=headers(other)).status_code == 401


def test_staff_factor_replay(eco_client):
    import secrets
    import time

    tc, sessions = eco_client
    key = secrets.token_bytes(20)
    with sessions() as db:
        db.add(StaffFactor(subject="eco_nurse", encrypted=encrypt_sensitive_json({"key": key.hex()})))
        db.commit()
    assert login(tc, "nurse").status_code == 401
    code = TOTP(key, 6, SHA1(), 30).generate(int(time.time())).decode()
    assert login(tc, "nurse", code).status_code == 200
    assert login(tc, "nurse", code).status_code == 401


def test_validation_never_echoes_sensitive_input(eco_client):
    tc, _ = eco_client
    r = tc.post(
        root + "/auth/login", json={"email": "invalid", "password": "private" * 200, "otp": "private"}
    )
    assert r.status_code == 422 and "private" not in r.text


def test_guardian_authority_withdrawal(eco_client, monkeypatch):
    from fastapi import HTTPException

    from app.services import privacy

    tc, sessions = eco_client
    data = login(tc).json()
    subject = data["user"]["id"]
    h = headers(data)
    op = officer(tc, monkeypatch)
    case = tc.post(
        base + "/requests", headers=h, json={"kind": "guardian", "details": "Synthetic verification"}
    ).json()["id"]
    url = base + "/operations/requests/" + case
    decision = {"status": "IN_REVIEW", "response": "Checking evidence", "evidenceId": str(uuid4())}
    assert tc.patch(url, headers=op, json=decision).status_code == 200
    birth = (datetime.now(timezone.utc).date() - timedelta(days=10)).isoformat()
    proof = {
        "name": "Synthetic minor",
        "birth": birth,
        "evidenceId": str(uuid4()),
        "validUntil": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
    }
    assert tc.post(url + "/verify", headers=op, json={**proof, "birth": "1980-01-01"}).status_code == 422
    assert tc.post(url + "/verify", headers=op, json=proof).status_code == 201
    monkeypatch.setattr(privacy, "restricted", lambda: True)
    assert tc.get(base + "/requests", headers=h).json()["verifications"][0]["id"] == case
    with sessions() as db:
        privacy.require_guardian(db, subject, proof["name"], birth)
        with pytest.raises(HTTPException):
            privacy.require_guardian(db, subject, "Other minor", birth)
    assert tc.delete(base + "/authorities/" + case, headers=h).status_code == 200
    assert not tc.get(base + "/requests", headers=h).json()["verifications"]
    with sessions() as db, pytest.raises(HTTPException):
        privacy.require_guardian(db, subject, proof["name"], birth)
