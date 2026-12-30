"""Run as a singleton supervised worker. Uses a DB-backed lease, heartbeat, and bounded retries."""

import logging
import os
import secrets
import signal
import time
from datetime import timedelta

import httpx

from app.db.session import SessionLocal
from app.models.lifeline import WorkerState, now
from app.services.lifeline import tick, utc
from app.services.lifeline_ops import WORKER_NAME
from app.services.lifeline_push import check_receipts, deliver_batch

_STOP = False


def _handle_stop(_signum, _frame):
    global _STOP
    _STOP = True


def acquire_worker_lease(db, owner_id: str, *, lease_seconds: int = 20, clock=now) -> bool:
    """Acquire or renew singleton worker lease. Returns False if another live worker holds it."""
    t = utc(clock())
    ws = db.get(WorkerState, WORKER_NAME, with_for_update=True)
    if ws is None:
        ws = WorkerState(
            name=WORKER_NAME,
            owner_id=owner_id,
            lease_expires_at=t + timedelta(seconds=lease_seconds),
            last_heartbeat_at=t,
            cycles_total=0,
            last_batch_sent=0,
        )
        db.add(ws)
        db.commit()
        return True

    if ws.owner_id and ws.owner_id != owner_id and ws.lease_expires_at and utc(ws.lease_expires_at) > t:
        return False

    ws.owner_id = owner_id
    ws.lease_expires_at = t + timedelta(seconds=lease_seconds)
    ws.last_heartbeat_at = t
    db.commit()
    return True


def release_worker_lease(db, owner_id: str) -> None:
    ws = db.get(WorkerState, WORKER_NAME, with_for_update=True)
    if ws and ws.owner_id == owner_id:
        ws.owner_id = None
        ws.lease_expires_at = None
        db.commit()


def run_worker_cycle(
    db,
    owner_id: str,
    *,
    push_enabled: bool | None = None,
    clock=now,
    http_client: httpx.Client | None = None,
    lease_seconds: int | None = None,
) -> dict:
    """Execute one guarded cycle: tick runs independently of optional push/receipt latency."""
    lease_sec = lease_seconds if lease_seconds is not None else max(5, int(os.getenv("LIFELINE_WORKER_LEASE_SECONDS", "20")))
    if not acquire_worker_lease(db, owner_id, lease_seconds=lease_sec, clock=clock):
        return {"skipped": True, "reason": "lease_held"}

    do_push = (
        push_enabled
        if push_enabled is not None
        else str(os.getenv("LIFELINE_PUSH", "0")).strip().lower() in {"1", "true", "yes"}
    )
    push_stats = {"claimed": 0, "accepted": 0, "retry": 0, "invalid": 0, "cancelled": 0, "exhausted": 0}
    receipt_stats = {"checked": 0, "ok": 0, "invalid": 0, "failed": 0}
    error_code = None

    try:
        tick(db, clock=clock)
        if do_push:
            push_stats = deliver_batch(
                db,
                worker_id=owner_id,
                clock=clock,
                client=http_client,
                lease_seconds=lease_sec,
            )
            receipt_stats = check_receipts(db, clock=clock, client=http_client)
    except Exception as exc:
        db.rollback()
        error_code = type(exc).__name__[:48]
        logging.exception("Lifeline worker cycle failed")
        raise
    finally:
        t_end = utc(clock())
        ws = db.get(WorkerState, WORKER_NAME, with_for_update=True)
        if ws and ws.owner_id == owner_id:
            ws.last_heartbeat_at = t_end
            ws.lease_expires_at = t_end + timedelta(seconds=lease_sec)
            if error_code is None:
                ws.last_cycle_ok_at = t_end
                ws.last_error_code = None
                ws.last_batch_sent = push_stats["accepted"]
                ws.cycles_total = (ws.cycles_total or 0) + 1
            else:
                ws.last_error_code = error_code
            db.commit()

    return {"skipped": False, "push": push_stats, "receipts": receipt_stats}


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, _handle_stop)
    signal.signal(signal.SIGINT, _handle_stop)
    worker_id = f"lw_{secrets.token_hex(6)}"
    backoff = 3
    try:
        while not _STOP:
            try:
                with SessionLocal() as db:
                    run_worker_cycle(db, worker_id)
                backoff = 3
            except Exception:
                backoff = min(30, backoff * 2)
            time.sleep(backoff)
    finally:
        try:
            with SessionLocal() as db:
                release_worker_lease(db, worker_id)
        except Exception:
            logging.exception("Lifeline worker lease release failed")
