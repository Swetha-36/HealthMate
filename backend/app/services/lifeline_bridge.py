"""Typed masked-calling bridge provider boundary, idempotency, and signed webhook verification."""

import hashlib
import hmac
import os
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Literal, Protocol
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.lifeline import BridgeRequest, now

BridgeKind = Literal["donor", "requester", "pharmacy", "ambulance"]
BridgeStatus = Literal["REQUESTED", "ACCEPTED_BY_GATEWAY", "CONNECTED", "FAILED", "ENDED"]

_MONOTONIC_RANK: dict[str, int] = {
    "REQUESTED": 0,
    "ACCEPTED_BY_GATEWAY": 1,
    "CONNECTED": 2,
    "FAILED": 3,
    "ENDED": 3,
}


@dataclass(frozen=True)
class BridgeCallRequest:
    kind: BridgeKind
    record_id: str
    caller_ref: str
    expires_at: datetime
    idempotency_key: str


@dataclass(frozen=True)
class BridgeCallResult:
    ok: bool
    status: BridgeStatus
    provider_ref: str | None = None
    error_code: str | None = None


class BridgeProvider(Protocol):
    def request_call(self, req: BridgeCallRequest) -> BridgeCallResult: ...


def _utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _allowed_hosts() -> set[str]:
    raw = os.getenv("LIFELINE_BRIDGE_ALLOWED_HOSTS", "")
    return {h.strip().lower() for h in raw.split(",") if h.strip()}


def is_bridge_url_valid(url: str) -> bool:
    if not url or not url.startswith("https://"):
        return False
    parsed = urlparse(url)
    host = (parsed.hostname or "").strip().lower()
    if not host:
        return False
    allowlist = _allowed_hosts()
    if allowlist and host not in allowlist:
        return False
    return True


def is_bridge_enabled() -> bool:
    url = (os.getenv("LIFELINE_BRIDGE_URL") or "").strip()
    secret = (os.getenv("LIFELINE_BRIDGE_KEY") or "").strip()
    return bool(secret and is_bridge_url_valid(url))


def bridge_mode() -> str:
    url = (os.getenv("LIFELINE_BRIDGE_URL") or "").strip()
    secret = (os.getenv("LIFELINE_BRIDGE_KEY") or "").strip()
    if not url and not secret:
        return "disabled"
    if secret and is_bridge_url_valid(url):
        return "enabled"
    return "invalid_partial"


class DisabledBridgeProvider:
    def request_call(self, _req: BridgeCallRequest) -> BridgeCallResult:
        return BridgeCallResult(ok=False, status="FAILED", error_code="Disabled")


class HttpBridgeProvider:
    def __init__(
        self,
        url: str,
        secret: str,
        *,
        timeout: float = 5.0,
        client: httpx.Client | None = None,
    ) -> None:
        self.url = url
        self.secret = secret
        self.timeout = timeout
        self._client = client

    def request_call(self, req: BridgeCallRequest) -> BridgeCallResult:
        if not is_bridge_url_valid(self.url) or not self.secret:
            return BridgeCallResult(ok=False, status="FAILED", error_code="ConfigInvalid")

        headers = {
            "Authorization": f"Bearer {self.secret}",
            "Idempotency-Key": req.idempotency_key,
        }
        payload = {
            "kind": req.kind,
            "record": req.record_id,
            "caller": req.caller_ref,
            "expires": _utc(req.expires_at).isoformat(),
        }
        try:
            if self._client is not None:
                res = self._client.post(
                    self.url,
                    headers=headers,
                    json=payload,
                    timeout=self.timeout,
                    follow_redirects=False,
                )
            else:
                with httpx.Client(follow_redirects=False, timeout=self.timeout) as client:
                    res = client.post(self.url, headers=headers, json=payload)

            if 300 <= res.status_code < 400:
                return BridgeCallResult(ok=False, status="FAILED", error_code="RedirectBlocked")
            if res.status_code >= 400:
                return BridgeCallResult(
                    ok=False,
                    status="FAILED",
                    error_code=f"Http{res.status_code}",
                )

            provider_ref = None
            try:
                body = res.json()
                if isinstance(body, dict):
                    raw_ref = body.get("callId") or body.get("id") or body.get("providerRef")
                    if isinstance(raw_ref, str) and raw_ref.strip():
                        provider_ref = raw_ref.strip()[:96]
            except Exception:
                provider_ref = None

            return BridgeCallResult(
                ok=True,
                status="ACCEPTED_BY_GATEWAY",
                provider_ref=provider_ref,
            )
        except httpx.TimeoutException:
            return BridgeCallResult(ok=False, status="FAILED", error_code="Timeout")
        except httpx.HTTPError:
            return BridgeCallResult(ok=False, status="FAILED", error_code="NetworkError")


def get_bridge_provider(client: httpx.Client | None = None) -> BridgeProvider:
    if not is_bridge_enabled():
        return DisabledBridgeProvider()
    return HttpBridgeProvider(
        url=(os.getenv("LIFELINE_BRIDGE_URL") or "").strip(),
        secret=(os.getenv("LIFELINE_BRIDGE_KEY") or "").strip(),
        client=client,
    )


def _idempotency_key(kind: BridgeKind, record_id: str, caller_ref: str, t: datetime) -> str:
    bucket = int(t.timestamp() // 30)
    raw = f"{kind}:{record_id}:{caller_ref}:{bucket}"
    return "brg_" + hashlib.sha256(raw.encode("utf-8")).hexdigest()[:40]


def request_masked_call(
    db: Session,
    *,
    kind: BridgeKind,
    record_id: str,
    caller_ref: str,
    expires_at: datetime,
    provider: BridgeProvider | None = None,
    clock=now,
) -> dict[str, Any]:
    """Execute one idempotent bridge request without automatic redial on uncertainty."""
    if provider is None:
        if not is_bridge_enabled():
            raise HTTPException(503, "Masked calls unavailable")
        provider = get_bridge_provider()

    t = _utc(clock())
    idem_key = _idempotency_key(kind, record_id, caller_ref, t)

    existing = db.query(BridgeRequest).filter_by(idempotency_key=idem_key).first()
    if existing:
        if existing.status in {"ACCEPTED_BY_GATEWAY", "CONNECTED"}:
            return {
                "ok": True,
                "status": existing.status,
                "requestId": existing.id,
                "deduplicated": True,
            }
        raise HTTPException(
            503,
            "A recent call attempt did not complete. Please wait before retrying.",
        )

    row = BridgeRequest(
        id="br_" + secrets.token_hex(12),
        kind=kind,
        record_id=record_id,
        caller_ref=caller_ref[:64],
        idempotency_key=idem_key,
        status="REQUESTED",
        created_at=t,
        updated_at=t,
    )
    db.add(row)
    db.flush()

    req = BridgeCallRequest(
        kind=kind,
        record_id=record_id,
        caller_ref=caller_ref[:64],
        expires_at=_utc(expires_at),
        idempotency_key=idem_key,
    )
    result = provider.request_call(req)
    row.status = result.status
    row.provider_ref = result.provider_ref
    row.error_code = result.error_code
    row.updated_at = _utc(clock())
    db.flush()

    if not result.ok:
        raise HTTPException(503, "Call provider unavailable")
    return {
        "ok": True,
        "status": row.status,
        "requestId": row.id,
        "deduplicated": False,
    }


def verify_bridge_webhook_signature(
    raw_body: bytes,
    timestamp_header: str | None,
    signature_header: str | None,
    *,
    secret: str | None = None,
    max_skew_seconds: int = 300,
    clock=now,
) -> None:
    signing_secret = (secret if secret is not None else os.getenv("LIFELINE_BRIDGE_WEBHOOK_SECRET", "")).strip()
    if not signing_secret:
        raise HTTPException(503, "Bridge webhook verification is not configured")
    if not timestamp_header or not signature_header:
        raise HTTPException(401, "Missing webhook signature headers")

    try:
        ts_val = int(timestamp_header.strip())
    except ValueError:
        raise HTTPException(401, "Invalid webhook timestamp") from None

    current_ts = int(_utc(clock()).timestamp())
    if abs(current_ts - ts_val) > max_skew_seconds:
        raise HTTPException(401, "Webhook timestamp outside replay window")

    expected = hmac.new(
        signing_secret.encode("utf-8"),
        f"{ts_val}.".encode("utf-8") + raw_body,
        hashlib.sha256,
    ).hexdigest()
    provided = signature_header.strip()
    if provided.startswith("sha256="):
        provided = provided[7:]
    if not hmac.compare_digest(expected, provided):
        raise HTTPException(401, "Invalid webhook signature")


def apply_bridge_webhook_status(
    db: Session,
    *,
    request_id: str | None,
    provider_ref: str | None,
    next_status: str,
    error_code: str | None = None,
    clock=now,
) -> dict[str, Any]:
    allowed = set(_MONOTONIC_RANK.keys())
    normalized = (next_status or "").strip().upper()
    if normalized not in allowed:
        raise HTTPException(422, "Unsupported bridge status")

    row = None
    if request_id:
        row = db.get(BridgeRequest, request_id, with_for_update=True)
    elif provider_ref:
        row = db.query(BridgeRequest).filter_by(provider_ref=provider_ref).with_for_update().first()
    if not row:
        raise HTTPException(404, "Bridge request not found")

    old_rank = _MONOTONIC_RANK.get(row.status, 0)
    new_rank = _MONOTONIC_RANK[normalized]
    if new_rank < old_rank:
        return {"ok": True, "ignored": True, "status": row.status}
    if row.status == normalized:
        return {"ok": True, "duplicate": True, "status": row.status}

    row.status = normalized
    if provider_ref and not row.provider_ref:
        row.provider_ref = provider_ref[:96]
    if error_code:
        row.error_code = str(error_code)[:48]
    row.updated_at = _utc(clock())
    if normalized == "FAILED" and row.created_at and _utc(row.created_at) < _utc(clock()) - timedelta(days=7):
        row.error_code = row.error_code or "Expired"
    db.commit()
    return {"ok": True, "status": row.status}
