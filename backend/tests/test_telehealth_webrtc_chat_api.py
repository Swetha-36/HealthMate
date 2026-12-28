"""Tests for WebRTC Telehealth signaling, Clinical Chat persistence, read receipts, and RBAC."""
import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.core.rate_limit import limiter
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app as fastapi_app
from app.models.domain import Appointment, Doctor, Patient, User


@pytest.fixture()
def telehealth_client():
    fd, db_path = tempfile.mkstemp(suffix=".sqlite")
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

    pw = hash_password("TestPass@2026")
    with TestingSession.begin() as db:
        db.add(User(id="u_pat1", email="priya@test.local", password_hash=pw, role="PATIENT", full_name="Priya Sharma", linked_patient_id="p_1", active=True))
        db.add(User(id="u_pat2", email="other@test.local", password_hash=pw, role="PATIENT", full_name="Other Patient", linked_patient_id="p_2", active=True))
        db.add(User(id="u_doc1", email="ananya@test.local", password_hash=pw, role="DOCTOR", full_name="Dr. Ananya Rao", linked_doctor_id="d_1", active=True))
        db.add(User(id="u_doc2", email="doc2@test.local", password_hash=pw, role="DOCTOR", full_name="Dr. Other", linked_doctor_id="d_2", active=True))
        db.flush()

        db.add(Patient(id="p_1", user_id="u_pat1", full_name="Priya Sharma", email="priya@test.local", gender="Female"))
        db.add(Patient(id="p_2", user_id="u_pat2", full_name="Other Patient", email="other@test.local", gender="Male"))
        db.add(Doctor(id="d_1", user_id="u_doc1", full_name="Dr. Ananya Rao", specialization="Cardiologist"))
        db.add(Doctor(id="d_2", user_id="u_doc2", full_name="Dr. Other", specialization="General"))
        db.flush()

        db.add(
            Appointment(
                id="appt_th_1",
                booking_code="HM-TH-101",
                patient_id="p_1",
                patient_name="Priya Sharma",
                doctor_id="d_1",
                appointment_date="2026-12-27",
                appointment_time="10:30",
                consultation_type="Video",
                status="Upcoming",
            )
        )

    with TestClient(fastapi_app) as client:
        yield client

    fastapi_app.dependency_overrides.clear()
    engine.dispose()
    Path(db_path).unlink(missing_ok=True)


def _login(client: TestClient, email: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": "TestPass@2026"})
    assert res.status_code == 200, res.text
    return res.json()["token"]


def test_telehealth_rest_rbac_chat_idempotency_read_receipts_and_call_events(telehealth_client: TestClient):
    pat_tok = _login(telehealth_client, "priya@test.local")
    doc_tok = _login(telehealth_client, "ananya@test.local")
    other_pat_tok = _login(telehealth_client, "other@test.local")
    other_doc_tok = _login(telehealth_client, "doc2@test.local")

    hp = {"Authorization": f"Bearer {pat_tok}"}
    hd = {"Authorization": f"Bearer {doc_tok}"}
    hop = {"Authorization": f"Bearer {other_pat_tok}"}
    hod = {"Authorization": f"Bearer {other_doc_tok}"}

    # 1. Unauthorized patient / doctor get 403
    assert telehealth_client.get("/api/v1/consultations/appt_th_1/rtc-config", headers=hop).status_code == 403
    assert telehealth_client.get("/api/v1/consultations/appt_th_1/messages", headers=hod).status_code == 403

    # 2. Authorized RTC config creates/returns VideoConsultationSession & ICE servers
    cfg = telehealth_client.get("/api/v1/consultations/appt_th_1/rtc-config", headers=hp)
    assert cfg.status_code == 200, cfg.text
    assert len(cfg.json()["iceServers"]) >= 1
    assert cfg.json()["signalingPath"] == "/ws/consultations/appt_th_1"
    assert cfg.json()["participantRole"] == "patient"

    # 3. Patient posts message (idempotent on clientTempId)
    m1 = telehealth_client.post(
        "/api/v1/consultations/appt_th_1/messages",
        headers=hp,
        json={"messageType": "text", "body": "Good morning Doctor", "clientTempId": "tmp_1"},
    )
    assert m1.status_code == 201, m1.text
    msg_id = m1.json()["message"]["id"]

    m1_dup = telehealth_client.post(
        "/api/v1/consultations/appt_th_1/messages",
        headers=hp,
        json={"messageType": "text", "body": "Good morning Doctor", "clientTempId": "tmp_1"},
    )
    assert m1_dup.status_code == 201
    assert m1_dup.json()["duplicate"] is True
    assert m1_dup.json()["message"]["id"] == msg_id

    # 4. Doctor sees unread count = 1
    unread = telehealth_client.get("/api/v1/consultations/unread-summary", headers=hd)
    assert unread.status_code == 200
    assert unread.json()["totalUnread"] == 1
    assert unread.json()["byAppointment"]["appt_th_1"] == 1

    # 5. Doctor marks read
    read_res = telehealth_client.post("/api/v1/consultations/appt_th_1/messages/read", headers=hd, json={})
    assert read_res.status_code == 200
    assert read_res.json()["updatedCount"] == 1

    # 6. Unread drops to 0
    assert telehealth_client.get("/api/v1/consultations/unread-summary", headers=hd).json()["totalUnread"] == 0

    # 7. Call lifecycle events append system pill
    evt = telehealth_client.post(
        "/api/v1/consultations/appt_th_1/call-events",
        headers=hd,
        json={"eventType": "ended", "durationSeconds": 185},
    )
    assert evt.status_code == 201
    assert "3m 05s" in evt.json()["systemMessage"]["body"]


def test_telehealth_websocket_rbac_and_glare_free_signaling(telehealth_client: TestClient):
    pat_tok = _login(telehealth_client, "priya@test.local")
    doc_tok = _login(telehealth_client, "ananya@test.local")
    other_tok = _login(telehealth_client, "other@test.local")

    # Unauthorized WS closed with 4403
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with telehealth_client.websocket_connect(
            "/ws/consultations/appt_th_1", subprotocols=["healthmate", other_tok]
        ):
            pass
    assert exc_info.value.code == 4403

    # Dual peer WS signaling handshake: doctor receives shouldCreateOffer=True
    with telehealth_client.websocket_connect(
        "/ws/consultations/appt_th_1", subprotocols=["healthmate", pat_tok]
    ) as ws_pat:
        pat_state = ws_pat.receive_json()
        assert pat_state["event"] == "room.state"
        assert pat_state["data"]["selfRole"] == "patient"

        with telehealth_client.websocket_connect(
            "/ws/consultations/appt_th_1", subprotocols=["healthmate", doc_tok]
        ) as ws_doc:
            doc_state = ws_doc.receive_json()
            assert doc_state["event"] == "room.state"
            assert doc_state["data"]["peerOnline"] is True

            # Patient gets presence update
            pres = ws_pat.receive_json()
            assert pres["event"] == "presence.update"

            # Patient joins call first
            ws_pat.send_json({"event": "rtc.join", "data": {"audioEnabled": True, "videoEnabled": True}})
            pat_join_evt = ws_doc.receive_json()
            assert pat_join_evt["event"] == "rtc.peer_joined"
            assert pat_join_evt["data"]["shouldCreateOffer"] is False

            # Doctor joins second -> doctor receives shouldCreateOffer=True!
            ws_doc.send_json({"event": "rtc.join", "data": {"audioEnabled": True, "videoEnabled": True}})
            doc_offer_cue = ws_doc.receive_json()
            assert doc_offer_cue["event"] == "rtc.peer_joined"
            assert doc_offer_cue["data"]["shouldCreateOffer"] is True

            pat_sees_doc = ws_pat.receive_json()
            assert pat_sees_doc["event"] == "rtc.peer_joined"
            assert pat_sees_doc["data"]["shouldCreateOffer"] is False

            # Relay SDP offer + typing + chat message
            ws_doc.send_json({"event": "rtc.offer", "data": {"sdp": {"type": "offer", "sdp": "v=0-test"}}})
            offer_evt = ws_pat.receive_json()
            assert offer_evt["event"] == "rtc.offer"
            assert offer_evt["data"]["sdp"]["sdp"] == "v=0-test"

            ws_pat.send_json({"event": "chat.typing", "data": {"isTyping": True}})
            typing_evt = ws_doc.receive_json()
            assert typing_evt["event"] == "chat.typing"
            assert typing_evt["data"]["isTyping"] is True

            ws_pat.send_json({"event": "chat.message", "data": {"messageType": "text", "body": "Live WS hi!"}})
            m_pat = ws_pat.receive_json()
            m_doc = ws_doc.receive_json()
            assert m_pat["event"] == "chat.message" and m_doc["event"] == "chat.message"
            assert m_doc["data"]["body"] == "Live WS hi!"
            assert m_doc["data"]["deliveredAt"] is not None
