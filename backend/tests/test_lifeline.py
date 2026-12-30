import base64
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.dependencies import AuthPrincipal, get_current_user
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.domain import Ambulance, EmergencyRequest, Hospital, HospitalBed, HospitalFacility, Patient
from app.models.lifeline import Access, Case, Donor, Hold, Ride, now
from app.models.pharmacy import PharmacyPartner
from app.services.lifeline import tick


@pytest.fixture
def flow(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path}/test.db", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, autoflush=False)
    with factory.begin() as db:
        db.add_all(
            [
                Hospital(
                    id="h",
                    name="Unit",
                    city="City",
                    latitude=17,
                    longitude=78,
                    address="Site",
                    phone="000",
                    verified_badge=True,
                ),
                HospitalFacility(id="f", hospital_id="h", facility_code="blood_bank", label="Blood bank"),
                Access(user_id="desk", bank="h"),
                Access(user_id="operator", pharmacy="rx", lat=17, lon=78),
                PharmacyPartner(
                    id="rx",
                    name="Shop",
                    license_number="x",
                    area="Town",
                    city="City",
                    phone="000",
                    is_24x7=True,
                ),
                Patient(id="requester", full_name="Test", qr_access_token="a" * 40, blood_group="A+"),
            ]
        )

    def getdb():
        with factory() as db:
            yield db

    app.dependency_overrides[get_db] = getdb

    def actor(name):
        role = (
            "HOSPITAL_ADMIN"
            if name == "desk"
            else "DOCTOR"
            if name == "doctor"
            else "AMBULANCE_STAFF"
            if name == "crew"
            else "PATIENT"
        )
        return AuthPrincipal(
            sub=name,
            email="",
            role=role,
            full_name=name,
            linked_hospital_id="h" if name in ("desk", "doctor", "crew") else None,
            linked_patient_id=name if role == "PATIENT" else None,
        )

    with TestClient(app) as client:

        def call(name, path, p=None, code=200):
            app.dependency_overrides[get_current_user] = lambda: actor(name)
            url = "/api/v1/lifeline/" + path
            r = client.get(url) if p is None else client.post(url, json=p)
            assert r.status_code == code, (r.status_code, r.text[:250])
            return r.json()

        yield call, factory
    app.dependency_overrides.clear()
    engine.dispose()


def test_blood(flow):
    call, factory = flow
    for uid, lat, group in [("near", 17, "A+"), ("far", 17.15, "A+"), ("wrong", 17, "B+")]:
        call(uid, "donor", dict(group=group, lat=lat, lon=78, available=True))
    p = dict(
        bank="h",
        product="PRBC",
        group="A+",
        units=1,
        nonce="unique-test-001",
        proof=base64.b64encode(b"\xff\xd8\xfftest").decode(),
    )
    cid = call("requester", "cases", p)["id"]
    path = "cases/" + cid
    assert call("requester", "cases", p)["id"] == cid
    assert not call("near", "board")["alerts"]
    call("near", path + "/proof", code=403)
    call("requester", path, {"action": "verify"}, 403)
    call("desk", path, {"action": "verify"})
    assert call("requester", "board")["cases"][0]["ring"] == 10
    assert not call("far", "board")["alerts"] and not call("wrong", "board")["alerts"]
    with factory() as db:
        db.get(Case, cid).verified = now() - timedelta(minutes=16)
        db.commit()
        tick(db)
        tick(db)
    assert len(call("far", "board")["alerts"]) == 1
    call("near", path, dict(action="accept"))
    token = call("near", "board")["alerts"][0]["token"]
    call("desk", path, dict(action="scan", token=token))
    call("desk", path, dict(action="scan", token=token), 409)
    row = call("desk", "board")["cases"][0]
    assert row["filled"] == 0
    call("desk", path, dict(action="donated", token=row["checks"][0], until="2099-01-01"))
    assert call("requester", "board")["cases"][0]["state"] == "FULFILLED"
    assert not call("far", "board")["alerts"]
    call("far", path, dict(action="accept"), 409)


def test_stock(flow):
    call, factory = flow
    p = dict(name="Sample", salt="Training", strength="5", batch="T", expiry="2099-01-01", count=1)
    call("requester", "stock", p, 403)
    lid = call("operator", "stock", p)["id"]
    x = dict(id=lid, units=1, version=1, nonce="stock-reserve-1")
    h = call("requester", "holds", x)["id"]
    assert call("requester", "holds", x)["id"] == h
    call("other", "holds", {**x, "version": 2}, 409)
    call("other", "holds/" + h + "/release", {}, 403)
    assert call("other", "stock")["items"][0]["available"] == 0
    with factory.begin() as db:
        db.get(Hold, h).expires = now() - timedelta(seconds=1)
    assert call("other", "stock")["items"][0]["available"] == 1
    call("operator", "stock/count", [dict(id=lid, version=1, count=2)], 409)
    call("operator", "stock/count", [dict(id=lid, version=2, count=2)])
    assert call("other", "stock")["items"][0]["available"] == 2


def test_guest_and_card(flow):
    call, factory = flow
    p = dict(receipt="b" * 42, lat=17, lon=78, fleet="BLS", landmark="Main entrance")
    result = call("guest", "transport", p)
    assert result["site"] == "Unit"
    assert call("guest", "transport", p)["id"] == result["id"]
    call("guest", "track", {"receipt": "z" * 42}, 404)
    call("other", "card", {"token": "a" * 40}, 403)
    assert call("desk", "card", {"token": "a" * 40})["blood"] == "A+"
    with factory.begin() as db:
        db.get(Patient, "requester").qr_include_blood = False
    assert call("desk", "card", {"token": "a" * 40})["blood"] is None
    with factory.begin() as db:
        db.get(Patient, "requester").qr_consent_granted = False
    call("desk", "card", {"token": "a" * 40}, 403)


def test_reject_and_expire(flow):
    call, factory = flow
    base = dict(
        bank="h", product="SDP", group="AB-", units=2, nonce="direct-case-key", ward="Desk", direct=True
    )
    call("requester", "cases", base, 403)
    cid = call("desk", "cases", base)["id"]
    with factory.begin() as db:
        db.get(Case, cid).expires = now() - timedelta(seconds=10)
    with factory() as db:
        tick(db)
    assert call("desk", "board")["cases"][0]["state"] == "EXPIRED"
    call("desk", "cases/" + cid, {"action": "revalidate"})
    assert call("desk", "board")["cases"][0]["state"] == "VERIFIED"
    base.update(direct=False, proof=base64.b64encode(b"\xff\xd8\xfftest").decode())
    path = "cases/" + call("requester", "cases", base)["id"]
    call("desk", path, dict(action="reject", reason="Incomplete"))
    assert call("requester", "board")["cases"][0]["reason"] == "Incomplete"
    call("desk", path, dict(action="verify"), 409)


def test_pass1_security_and_gaps(flow, monkeypatch):
    call, factory = flow
    monkeypatch.setenv("LIFELINE_BRIDGE_URL", "https://bridge.example/call")
    monkeypatch.setenv("LIFELINE_BRIDGE_KEY", "test-secret-key")
    bridge_calls = []

    import json as _json

    import httpx

    from app.services.lifeline_bridge import HttpBridgeProvider

    def fake_handler(request: httpx.Request) -> httpx.Response:
        bridge_calls.append({"url": str(request.url), "json": _json.loads(request.content.decode())})
        return httpx.Response(200, json={"callId": "call_pass1_1"})

    mock_client = httpx.Client(transport=httpx.MockTransport(fake_handler))
    monkeypatch.setattr(
        "app.services.lifeline_bridge.get_bridge_provider",
        lambda client=None: HttpBridgeProvider(
            url="https://bridge.example/call",
            secret="test-secret-key",
            client=mock_client,
        ),
    )

    # 1. Rate-limit decorators wired on guest endpoints and normal calls succeed
    from app.routers import lifeline as lr

    assert hasattr(lr.new_receipt, "__wrapped__") or callable(lr.new_receipt)
    receipt_body = call("guest", "receipt", {})
    assert len(receipt_body["receipt"]) >= 32
    from app.main import app as fastapi_app

    route_paths = set(fastapi_app.openapi()["paths"].keys())
    assert "/api/v1/lifeline/bridge/ambulance" in route_paths
    assert "/api/v1/lifeline/receipt" in route_paths
    assert "/api/v1/lifeline/track" in route_paths
    assert lr.limiter._route_limits.get("app.routers.lifeline.new_receipt")
    assert lr.limiter._route_limits.get("app.routers.lifeline.track")
    assert lr.limiter._route_limits.get("app.routers.lifeline.bridge_ambulance")

    # 2. DOCTOR can scan Medical ID QR; PATIENT and revoked token still rejected
    assert call("doctor", "card", {"token": "a" * 40})["blood"] == "A+"
    call("other", "card", {"token": "a" * 40}, 403)
    with factory.begin() as db:
        db.get(Patient, "requester").qr_consent_granted = False
    call("doctor", "card", {"token": "a" * 40}, 403)

    # 3. accept returns token, board exposes anonymized radar & donors, bridge/requester enforced
    call("near", "donor", dict(group="A+", lat=17.0, lon=78.0, available=True))
    p = dict(
        bank="h",
        product="SDP",
        group="A+",
        units=2,
        critical=True,
        ward="ICU-4",
        nonce="pass1-sdp-001",
        proof=base64.b64encode(b"\xff\xd8\xfftest").decode(),
    )
    cid = call("requester", "cases", p)["id"]
    path = "cases/" + cid
    call("desk", path, {"action": "verify"})

    # 0 accepted donors -> bridge/requester rejected
    call("requester", "bridge/requester/" + cid, {}, 409)

    # Radar contains only anonymized fields (no ward, owner, member)
    near_board = call("near", "board")
    assert near_board["masked"] is True
    assert len(near_board["radar"]) == 1
    radar_item = near_board["radar"][0]
    assert set(radar_item.keys()) == {"id", "bank", "group", "product", "remaining", "critical", "distance"}
    assert "ward" not in radar_item
    assert "owner" not in radar_item
    assert "member" not in radar_item

    # inbox exposes units, expires, and masked
    inbox = call("near", "inbox")
    assert inbox["masked"] is True
    assert inbox["alerts"][0]["units"] == 2
    assert inbox["alerts"][0]["expires"] is not None

    # accept returns token directly
    acc = call("near", path, {"action": "accept"})
    assert acc["state"] == "VERIFIED"
    assert acc["token"]

    # requester board exposes anonymized donors list (no user ID / phone / name / coords)
    req_case = call("requester", "board")["cases"][0]
    assert len(req_case["donors"]) == 1
    assert req_case["donors"][0]["alias"] == "Donor #1"
    assert req_case["donors"][0]["state"] == "ACCEPTED"
    assert set(req_case["donors"][0].keys()) == {"alias", "distance", "state"}

    # bridge/requester authorizes case owner only, rejects non-owners
    call("other", "bridge/requester/" + cid, {}, 403)
    call("requester", "bridge/requester/" + cid, {})
    assert bridge_calls[-1]["json"]["kind"] == "requester"

    # 4. donated without `until` auto-sets +14d for SDP and +90d for PRBC
    call("desk", path, {"action": "scan", "token": acc["token"]})
    sdp_check = call("desk", "board")["cases"][0]["checks"][0]
    call("desk", path, {"action": "donated", "token": sdp_check, "units": 1})
    with factory() as db:
        donor = db.get(Donor, "near")
        delta_days = (donor.until.date() - now().date()).days
        assert delta_days in (13, 14)
        # Re-enable donor for PRBC check
        donor.active = True
        donor.until = None
        donor.refreshed = now()
        db.commit()

    prbc_id = call(
        "requester",
        "cases",
        dict(
            bank="h",
            product="PRBC",
            group="A+",
            units=1,
            nonce="pass1-prbc-001",
            proof=base64.b64encode(b"\xff\xd8\xfftest").decode(),
        ),
    )["id"]
    call("desk", "cases/" + prbc_id, {"action": "verify"})
    prbc_acc = call("near", "cases/" + prbc_id, {"action": "accept"})
    call("desk", "cases/" + prbc_id, {"action": "scan", "token": prbc_acc["token"]})
    prbc_check = [c for c in call("desk", "board")["cases"] if c["id"] == prbc_id][0]["checks"][0]
    call("desk", "cases/" + prbc_id, {"action": "donated", "token": prbc_check, "units": 1})
    with factory() as db:
        donor = db.get(Donor, "near")
        delta_days = (donor.until.date() - now().date()).days
        assert delta_days in (89, 90)

    # 5. stock includes masked boolean
    assert call("requester", "stock")["masked"] is True

    # 6. ER bed hold handoverCode + track + bridge/ambulance
    with factory.begin() as db:
        db.add(HospitalBed(id="bed_er", hospital_id="h", category="Emergency", total_beds=5, available_beds=3))
        db.add(
            Ambulance(
                id="amb_1",
                hospital_id="h",
                vehicle_number="TS09EM108",
                category="Basic Life Support",
                driver_name="Crew A",
                driver_phone="000",
                availability_status="Available",
                staff_user_id="crew",
            )
        )
    rec = receipt_body["receipt"]
    ride = call(
        "guest",
        "transport",
        {"receipt": rec, "lat": 17.0, "lon": 78.0, "fleet": "BLS", "landmark": "Gate 2"},
    )
    assert ride["masked"] is True
    assert ride["handoverCode"] is None
    bed_res = call("desk", "beds/" + ride["id"], {})
    assert bed_res["handoverCode"].startswith("ER-HOLD-")
    assert len(bed_res["handoverCode"]) == 12
    tracked = call("guest", "track", {"receipt": rec})
    assert tracked["handoverCode"] == bed_res["handoverCode"]
    assert tracked["masked"] is True

    # bridge/ambulance succeeds for active assigned ride, rejects invalid/unassigned
    call("guest", "bridge/ambulance", {"receipt": rec})
    assert bridge_calls[-1]["json"]["kind"] == "ambulance"
    call("guest", "bridge/ambulance", {"receipt": "z" * 42}, 404)
    with factory.begin() as db:
        r_row = db.query(Ride).filter_by(incident=ride["id"]).first()
        s_row = db.get(EmergencyRequest, r_row.incident)
        s_row.assigned_ambulance_id = None
    call("guest", "bridge/ambulance", {"receipt": rec}, 409)
