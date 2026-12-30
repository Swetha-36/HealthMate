"""Resilient Expo push delivery and receipt reconciliation with durable invite leases."""

import os
import random
from datetime import datetime, timedelta
from typing import Any

import httpx
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.security import decrypt_sensitive_json
from app.models.lifeline import Case, Donor, Invite, now
from app.services.lifeline import active, utc

RETRYABLE_ERROR_CODES = {"MessageRateExceeded", "Http429", "Http500", "Http502", "Http503", "Http504", "Timeout", "NetworkError"}


def _env_int(name: str, default: int, minimum: int = 1, maximum: int = 500) -> int:
    try:
        val = int(os.getenv(name, str(default)))
    except ValueError:
        return default
    return max(minimum, min(maximum, val))


def _backoff_seconds(attempts: int, retry_after_header: str | None = None, rng=None) -> int:
    if retry_after_header:
        try:
            ra = int(float(retry_after_header.strip()))
            if ra > 0:
                return min(600, max(5, ra))
        except ValueError:
            pass
    base = min(300, 5 * (2 ** max(0, attempts - 1)))
    jitter_source = rng if rng is not None else random
    jitter = jitter_source.uniform(0.8, 1.2)
    return max(5, min(600, int(base * jitter)))


def _safe_error_code(raw: str | None) -> str:
    if not raw:
        return "UnknownError"
    cleaned = "".join(ch for ch in str(raw) if ch.isalnum() or ch in {"_", "-"})
    return (cleaned or "UnknownError")[:48]


def _clear_token_if_unchanged(donor: Donor | None, sent_at: datetime | None) -> bool:
    """Only clear a dead push token when it has not been replaced since the invite was sent."""
    if not donor or not donor.device:
        return False
    if donor.device_updated_at and sent_at and utc(donor.device_updated_at) > utc(sent_at):
        return False
    donor.device = None
    donor.device_installation_id = None
    return True


def _requeue_or_exhaust(invite: Invite, t: datetime, err_code: str, max_attempts: int, retry_after: str | None = None) -> None:
    invite.last_error_code = _safe_error_code(err_code)
    invite.lease_owner = None
    invite.lease_expires_at = None
    if invite.delivery_attempts >= max_attempts:
        invite.delivery_state = "EXHAUSTED"
        invite.next_attempt_at = None
    else:
        invite.delivery_state = "RETRY_SCHEDULED"
        invite.next_attempt_at = t + timedelta(seconds=_backoff_seconds(invite.delivery_attempts, retry_after))


def deliver_batch(
    db: Session,
    *,
    worker_id: str,
    clock=now,
    client: httpx.Client | None = None,
    push_url: str | None = None,
    batch_size: int | None = None,
    max_attempts: int | None = None,
    lease_seconds: int | None = None,
) -> dict[str, int]:
    """Claim one bounded batch of eligible invites, release DB locks during HTTP, and commit outcomes safely."""
    t = utc(clock())
    url = (push_url or os.getenv("LIFELINE_PUSH_URL") or "https://exp.host/--/api/v2/push/send").strip()
    if not url.startswith("https://"):
        return {"claimed": 0, "accepted": 0, "retry": 0, "invalid": 0, "cancelled": 0, "exhausted": 0}

    limit = batch_size if batch_size is not None else _env_int("LIFELINE_PUSH_BATCH_SIZE", 50, 1, 100)
    max_tries = max_attempts if max_attempts is not None else _env_int("LIFELINE_PUSH_MAX_ATTEMPTS", 5, 1, 20)
    lease_sec = lease_seconds if lease_seconds is not None else _env_int("LIFELINE_WORKER_LEASE_SECONDS", 20, 5, 300)

    # Phase 1: Claim bounded eligible batch in a short transaction (fair order: critical first, then oldest)
    candidates = (
        db.query(Invite, Case, Donor)
        .join(Case, Invite.case_id == Case.id)
        .join(Donor, Invite.donor == Donor.user_id)
        .filter(
            Invite.state == "OFFERED",
            Invite.delivery_state.in_(["QUEUED", "RETRY_SCHEDULED", "SUBMITTED"]),
            or_(Invite.next_attempt_at.is_(None), Invite.next_attempt_at <= t),
            or_(Invite.lease_expires_at.is_(None), Invite.lease_expires_at <= t),
        )
        .order_by(Case.critical.desc(), Invite.id.asc())
        .limit(limit)
        .all()
    )

    stats = {"claimed": 0, "accepted": 0, "retry": 0, "invalid": 0, "cancelled": 0, "exhausted": 0}
    outbound: list[dict[str, Any]] = []
    for inv, case, donor in candidates:
        stats["claimed"] += 1
        # Re-check business validity before claiming
        if case.state != "VERIFIED" or not case.expires or utc(case.expires) <= t:
            inv.delivery_state = "EXPIRED"
            inv.lease_owner = None
            inv.lease_expires_at = None
            stats["cancelled"] += 1
            continue
        if not active(donor, t) or donor.group != case.group or not donor.device:
            inv.delivery_state = "CANCELLED"
            inv.lease_owner = None
            inv.lease_expires_at = None
            stats["cancelled"] += 1
            continue

        # Decrypt token safely so one bad token never poisons the batch
        try:
            decrypted = decrypt_sensitive_json(donor.device)
            token = decrypted.get("token") if isinstance(decrypted, dict) else None
            if not isinstance(token, str) or not token.startswith(("ExponentPushToken[", "ExpoPushToken[")):
                raise ValueError("Invalid token")
        except Exception:
            inv.delivery_state = "INVALID_DESTINATION"
            inv.last_error_code = "DecryptError"
            inv.lease_owner = None
            inv.lease_expires_at = None
            stats["invalid"] += 1
            continue

        inv.delivery_state = "SUBMITTED"
        inv.delivery_attempts = (inv.delivery_attempts or 0) + 1
        inv.lease_owner = worker_id
        inv.lease_expires_at = t + timedelta(seconds=lease_sec)
        outbound.append(
            {
                "invite_id": inv.id,
                "case_id": case.id,
                "donor_id": donor.user_id,
                "token_updated_at": utc(donor.device_updated_at),
                "message": {
                    "to": token,
                    "title": "HealthMate",
                    "body": "Open the app to review a new volunteer request.",
                    "data": {"screen": "Lifeline"},
                },
            }
        )

    db.commit()
    if not outbound:
        return stats

    # Phase 2: Network I/O strictly outside any DB write lock
    payload = [item["message"] for item in outbound]
    http_error_code: str | None = None
    retry_after: str | None = None
    tickets: list[Any] | None = None
    try:
        if client is not None:
            res = client.post(url, json=payload, timeout=6, follow_redirects=False)
        else:
            with httpx.Client(follow_redirects=False, timeout=6) as http_client:
                res = http_client.post(url, json=payload)

        if 300 <= res.status_code < 400:
            http_error_code = "RedirectBlocked"
        elif res.status_code == 429:
            http_error_code = "Http429"
            retry_after = res.headers.get("retry-after")
        elif res.status_code in (401, 403):
            http_error_code = f"CredentialError{res.status_code}"
        elif res.status_code >= 400:
            http_error_code = f"Http{res.status_code}"
        else:
            parsed = res.json()
            data_field = parsed.get("data") if isinstance(parsed, dict) else None
            if not isinstance(data_field, list):
                http_error_code = "MalformedResponse"
            else:
                tickets = data_field
    except httpx.TimeoutException:
        http_error_code = "Timeout"
    except httpx.HTTPError:
        http_error_code = "NetworkError"
    except Exception:
        http_error_code = "MalformedResponse"

    # Phase 3: Re-validate live state before persisting provider outcomes
    now_commit = utc(clock())
    for idx, item in enumerate(outbound):
        live_inv = db.get(Invite, item["invite_id"], with_for_update=True)
        if not live_inv or live_inv.lease_owner != worker_id:
            continue
        live_case = db.get(Case, item["case_id"])
        live_donor = db.get(Donor, item["donor_id"])

        # Mid-flight cancellation / expiration wins over stale retry updates
        if live_inv.state != "OFFERED":
            live_inv.delivery_state = "CANCELLED"
            live_inv.lease_owner = None
            live_inv.lease_expires_at = None
            stats["cancelled"] += 1
            continue
        if not live_case or live_case.state != "VERIFIED" or not live_case.expires or utc(live_case.expires) <= now_commit:
            live_inv.delivery_state = "EXPIRED"
            live_inv.lease_owner = None
            live_inv.lease_expires_at = None
            stats["cancelled"] += 1
            continue

        if http_error_code is not None:
            if http_error_code.startswith("CredentialError") or http_error_code == "RedirectBlocked":
                _requeue_or_exhaust(live_inv, now_commit, http_error_code, live_inv.delivery_attempts)
                stats["exhausted"] += 1
            else:
                _requeue_or_exhaust(live_inv, now_commit, http_error_code, max_tries, retry_after=retry_after)
                if live_inv.delivery_state == "EXHAUSTED":
                    stats["exhausted"] += 1
                else:
                    stats["retry"] += 1
            continue

        if tickets is None or idx >= len(tickets) or not isinstance(tickets[idx], dict):
            _requeue_or_exhaust(live_inv, now_commit, "PartialResponse", max_tries)
            if live_inv.delivery_state == "EXHAUSTED":
                stats["exhausted"] += 1
            else:
                stats["retry"] += 1
            continue

        ticket = tickets[idx]
        t_status = ticket.get("status")
        if t_status == "ok":
            live_inv.sent = now_commit
            live_inv.delivery_state = "TICKET_ACCEPTED"
            raw_tid = ticket.get("id")
            if isinstance(raw_tid, str) and raw_tid.strip():
                live_inv.provider_ticket_id = raw_tid.strip()[:96]
            live_inv.last_error_code = None
            live_inv.next_attempt_at = None
            live_inv.lease_owner = None
            live_inv.lease_expires_at = None
            stats["accepted"] += 1
        else:
            err_code = _safe_error_code((ticket.get("details") or {}).get("error") or ticket.get("message") or "PushError")
            if err_code == "DeviceNotRegistered":
                _clear_token_if_unchanged(live_donor, item["token_updated_at"])
                live_inv.delivery_state = "INVALID_DESTINATION"
                live_inv.last_error_code = err_code
                live_inv.lease_owner = None
                live_inv.lease_expires_at = None
                stats["invalid"] += 1
            elif err_code in RETRYABLE_ERROR_CODES:
                _requeue_or_exhaust(live_inv, now_commit, err_code, max_tries)
                if live_inv.delivery_state == "EXHAUSTED":
                    stats["exhausted"] += 1
                else:
                    stats["retry"] += 1
            else:
                live_inv.delivery_state = "INVALID_DESTINATION"
                live_inv.last_error_code = err_code
                live_inv.lease_owner = None
                live_inv.lease_expires_at = None
                stats["invalid"] += 1

    db.commit()
    return stats


def check_receipts(
    db: Session,
    *,
    clock=now,
    client: httpx.Client | None = None,
    receipts_url: str | None = None,
    batch_size: int | None = None,
) -> dict[str, int]:
    """Reconcile Expo push receipts for TICKET_ACCEPTED invites without wiping rotated tokens."""
    t = utc(clock())
    url = (
        receipts_url
        or os.getenv("LIFELINE_PUSH_RECEIPTS_URL")
        or "https://exp.host/--/api/v2/push/getReceipts"
    ).strip()
    if not url.startswith("https://"):
        return {"checked": 0, "ok": 0, "invalid": 0, "failed": 0}

    limit = batch_size if batch_size is not None else _env_int("LIFELINE_PUSH_BATCH_SIZE", 50, 1, 100)
    rows = (
        db.query(Invite)
        .filter(
            Invite.delivery_state == "TICKET_ACCEPTED",
            Invite.provider_ticket_id.isnot(None),
            or_(Invite.receipt_checked_at.is_(None), Invite.receipt_checked_at <= t - timedelta(minutes=5)),
        )
        .order_by(Invite.sent.asc())
        .limit(limit)
        .all()
    )
    stats = {"checked": 0, "ok": 0, "invalid": 0, "failed": 0}
    if not rows:
        return stats

    ticket_ids = [r.provider_ticket_id for r in rows]
    receipt_map: dict[str, Any] = {}
    try:
        if client is not None:
            res = client.post(url, json={"ids": ticket_ids}, timeout=6, follow_redirects=False)
        else:
            with httpx.Client(follow_redirects=False, timeout=6) as http_client:
                res = http_client.post(url, json={"ids": ticket_ids})
        if res.status_code >= 400 or (300 <= res.status_code < 400):
            stats["failed"] = len(rows)
            return stats
        body = res.json()
        data_field = body.get("data") if isinstance(body, dict) else None
        if not isinstance(data_field, dict):
            stats["failed"] = len(rows)
            return stats
        receipt_map = data_field
    except Exception:
        stats["failed"] = len(rows)
        return stats

    now_checked = utc(clock())
    for inv in rows:
        inv.receipt_checked_at = now_checked
        rec = receipt_map.get(inv.provider_ticket_id or "")
        if not isinstance(rec, dict):
            continue
        stats["checked"] += 1
        if rec.get("status") == "ok":
            inv.delivery_state = "RECEIPT_OK"
            inv.last_error_code = None
            stats["ok"] += 1
        else:
            err_code = _safe_error_code((rec.get("details") or {}).get("error") or rec.get("message") or "ReceiptError")
            inv.last_error_code = err_code
            inv.delivery_state = "INVALID_DESTINATION" if err_code == "DeviceNotRegistered" else "EXHAUSTED"
            if err_code == "DeviceNotRegistered":
                donor = db.get(Donor, inv.donor)
                _clear_token_if_unchanged(donor, utc(inv.sent))
            stats["invalid"] += 1

    db.commit()
    return stats
