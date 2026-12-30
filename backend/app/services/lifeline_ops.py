"""Read-only redacted preflight, aggregate metrics, and operator recovery helpers."""

import os
from datetime import datetime, timedelta, timezone
from typing import Any

from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import func, inspect, text
from sqlalchemy.orm import Session

from app.core.config import BASE_DIR, Settings, get_settings
from app.models.domain import EmergencyRequest, User
from app.models.lifeline import BridgeRequest, Case, Hold, Invite, Ride, WorkerState, now
from app.services.lifeline import utc

WORKER_NAME = "lifeline_worker"
REQUIRED_TABLES = (
    "lifeline_staff",
    "lifeline_donors",
    "lifeline_cases",
    "lifeline_invites",
    "lifeline_lots",
    "lifeline_holds",
    "lifeline_rides",
    "lifeline_bank_offers",
    "lifeline_worker_state",
    "lifeline_bridge_requests",
)


def _source_alembic_head() -> str | None:
    try:
        cfg = Config(str(BASE_DIR / "alembic.ini"))
        cfg.set_main_option("script_location", str(BASE_DIR / "alembic"))
        heads = ScriptDirectory.from_config(cfg).get_heads()
        return heads[0] if len(heads) == 1 else f"MULTIPLE:{','.join(heads)}"
    except Exception:
        return None


def collect_lifeline_metrics(db: Session, *, clock=now, settings: Settings | None = None) -> dict[str, Any]:
    """Return aggregate operational metrics ONLY — zero IDs, names, phones, coords, or PHI."""
    cfg = settings or get_settings()
    t = utc(clock())
    stale_sec = max(10, int(os.getenv("LIFELINE_WORKER_STALE_SECONDS", str(cfg.lifeline_worker_stale_seconds))))

    ws = db.get(WorkerState, WORKER_NAME)
    last_ok = utc(ws.last_cycle_ok_at) if ws and ws.last_cycle_ok_at else None
    worker_age_sec = int((t - last_ok).total_seconds()) if last_ok else None
    worker_stale = worker_age_sec is None or worker_age_sec > stale_sec

    oldest_pending = (
        db.query(func.min(Case.opened)).filter(Case.state == "PENDING").scalar()
    )
    oldest_pending_age_sec = (
        max(0, int((t - utc(oldest_pending)).total_seconds())) if oldest_pending else 0
    )

    queue_rows = (
        db.query(Invite.delivery_state, func.count(Invite.id))
        .group_by(Invite.delivery_state)
        .all()
    )
    queue_by_state = {str(st or "UNKNOWN"): int(cnt) for st, cnt in queue_rows}

    expired_hold_lag = (
        db.query(func.count(Hold.id))
        .filter(Hold.state == "HELD", Hold.expires <= t)
        .scalar()
        or 0
    )

    stale_cutoff = t - timedelta(seconds=120)
    active_rides = (
        db.query(func.count(Ride.id))
        .join(EmergencyRequest, EmergencyRequest.id == Ride.incident)
        .filter(
            EmergencyRequest.status.notin_(["CANCELLED", "PATIENT_ARRIVED"]),
            EmergencyRequest.assigned_ambulance_id.isnot(None),
            Ride.created > t - timedelta(hours=24),
            EmergencyRequest.updated_at < stale_cutoff,
        )
        .scalar()
        or 0
    )

    bridge_rows = (
        db.query(BridgeRequest.status, func.count(BridgeRequest.id))
        .group_by(BridgeRequest.status)
        .all()
    )
    bridge_by_status = {str(st or "UNKNOWN"): int(cnt) for st, cnt in bridge_rows}

    life_status = cfg.lifeline_status()
    return {
        "workerName": WORKER_NAME,
        "lastCycleOkAt": last_ok.isoformat() if last_ok else None,
        "workerAgeSec": worker_age_sec,
        "workerStale": worker_stale,
        "workerLastErrorCode": ws.last_error_code if ws else None,
        "workerCyclesTotal": int(ws.cycles_total) if ws else 0,
        "oldestPendingCaseAgeSec": oldest_pending_age_sec,
        "queueDepthByState": queue_by_state,
        "retryCount": queue_by_state.get("RETRY_SCHEDULED", 0),
        "exhaustedCount": queue_by_state.get("EXHAUSTED", 0),
        "receiptBacklogCount": queue_by_state.get("TICKET_ACCEPTED", 0),
        "expiredHoldLagCount": int(expired_hold_lag),
        "staleRideTrackingCount": int(active_rides),
        "bridgeCountsByStatus": bridge_by_status,
        "pushMode": life_status["pushMode"],
        "bridgeMode": life_status["bridgeMode"],
        "bridgeWebhookEnabled": life_status["bridgeWebhookEnabled"],
        "measuredAt": t.isoformat(),
    }


def run_preflight(db: Session, *, settings: Settings | None = None, clock=now) -> tuple[int, dict[str, Any]]:
    """Read-only redacted environment & database readiness report. Exit codes: 0=OK, 1=DEGRADED, 2=FAIL."""
    cfg = settings or get_settings()
    checks: dict[str, dict[str, Any]] = {}
    exit_code = 0

    def record(name: str, status_label: str, detail: str) -> None:
        nonlocal exit_code
        checks[name] = {"status": status_label, "detail": detail}
        if status_label == "FAIL":
            exit_code = max(exit_code, 2)
        elif status_label == "WARN":
            exit_code = max(exit_code, 1)

    # 1. Database reachability & dialect
    dialect = "unknown"
    try:
        db.execute(text("SELECT 1"))
        dialect = db.bind.dialect.name if db.bind else "unknown"
        record("database", "OK", f"Reachable ({dialect})")
    except Exception:
        record("database", "FAIL", "Database connectivity failed")
        return 2, {"overall": "FAIL", "exitCode": 2, "checks": checks}

    # 2. Schema revision & required tables
    inspector = inspect(db.bind)
    existing_tables = set(inspector.get_table_names())
    missing_tables = [t for t in REQUIRED_TABLES if t not in existing_tables]
    source_head = _source_alembic_head()
    db_rev = None
    if "alembic_version" in existing_tables:
        row = db.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).fetchone()
        db_rev = row[0] if row else None
    if missing_tables:
        record("schema", "FAIL", f"Missing tables: {','.join(missing_tables)}")
    elif source_head and db_rev and db_rev != source_head:
        record("schema", "WARN", f"DB revision ({db_rev}) differs from source head ({source_head})")
    elif not db_rev:
        record("schema", "WARN", f"No alembic_version row; source head={source_head}")
    else:
        record("schema", "OK", f"At head {db_rev}")

    # 3. PostGIS support (required on PostgreSQL)
    if dialect == "postgresql":
        try:
            ext = db.execute(text("SELECT 1 FROM pg_extension WHERE extname = 'postgis'")).fetchone()
            record("postgis", "OK" if ext else "FAIL", "PostGIS extension installed" if ext else "PostGIS missing")
        except Exception:
            record("postgis", "WARN", "Could not inspect pg_extension")
    else:
        record("postgis", "WARN", "SQLite dialect (non-spatial fallback; staging requires PostGIS)")

    # 4. Secrets / encryption config strength (never print values!)
    env_mode = cfg.environment
    jwt_weak = "dev-only" in cfg.jwt_secret_key or "change-me" in cfg.jwt_secret_key or len(cfg.jwt_secret_key) < 32
    enc_weak = "dev-only" in cfg.encryption_key or "change-me" in cfg.encryption_key or len(cfg.encryption_key) < 24
    if env_mode == "production" and (jwt_weak or enc_weak):
        record("secrets", "FAIL", "Weak or placeholder JWT/ENCRYPTION key in production")
    elif jwt_weak or enc_weak:
        record("secrets", "WARN", "Dev/placeholder JWT or ENCRYPTION key active (non-production only)")
    else:
        record("secrets", "OK", "JWT and AES-256-GCM key lengths look configured")

    # 5. Lifeline provider modes (fail closed on partial config)
    life_status = cfg.lifeline_status()
    if life_status["pushMode"] == "invalid_partial" or life_status["bridgeMode"] == "invalid_partial":
        record("providers", "FAIL", f"Partial provider config (push={life_status['pushMode']}, bridge={life_status['bridgeMode']})")
    elif life_status["pushEnabled"] or life_status["bridgeEnabled"]:
        record("providers", "OK", f"push={life_status['pushMode']}, bridge={life_status['bridgeMode']}, webhook={life_status['bridgeWebhookEnabled']}")
    else:
        record("providers", "OK", "Optional external providers safely disabled (default)")

    # 6. Check for demo accounts in production
    if "users" in existing_tables:
        demo_count = db.query(func.count(User.id)).filter(User.email.like("%.demo")).scalar() or 0
        if env_mode == "production" and demo_count > 0:
            record("demo_accounts", "FAIL", f"Found {demo_count} .demo account(s) in production")
        elif demo_count > 0:
            record("demo_accounts", "WARN", f"Found {demo_count} .demo account(s) (non-production)")
        else:
            record("demo_accounts", "OK", "No .demo accounts detected")

    # 7. Worker freshness
    if "lifeline_worker_state" in existing_tables:
        metrics = collect_lifeline_metrics(db, clock=clock, settings=cfg)
        if metrics["workerStale"]:
            record("worker", "WARN", "Worker heartbeat absent or stale")
        else:
            record("worker", "OK", f"Heartbeat fresh ({metrics['workerAgeSec']}s old)")
    else:
        metrics = {}
        record("worker", "FAIL", "lifeline_worker_state table missing")

    overall = "OK" if exit_code == 0 else ("DEGRADED" if exit_code == 1 else "FAIL")
    return exit_code, {
        "overall": overall,
        "exitCode": exit_code,
        "environment": env_mode,
        "checks": checks,
        "metrics": metrics,
        "checkedAt": datetime.now(timezone.utc).isoformat(),
    }


def recover_stuck_worker_state(db: Session, *, force: bool = False, clock=now) -> dict[str, Any]:
    """Release expired/stuck worker lease and expired invite leases cleanly."""
    t = utc(clock())
    ws = db.get(WorkerState, WORKER_NAME, with_for_update=True)
    worker_cleared = False
    if ws and (force or (ws.lease_expires_at and utc(ws.lease_expires_at) <= t)):
        ws.owner_id = None
        ws.lease_expires_at = None
        worker_cleared = True

    invite_filter = Invite.lease_owner.isnot(None)
    if not force:
        invite_filter = Invite.lease_expires_at <= t
    cleared_invites = (
        db.query(Invite)
        .filter(Invite.delivery_state == "SUBMITTED", invite_filter)
        .update(
            {
                "delivery_state": "RETRY_SCHEDULED",
                "lease_owner": None,
                "lease_expires_at": None,
                "next_attempt_at": t,
                "last_error_code": "LeaseRecovered",
            },
            synchronize_session=False,
        )
    )
    db.commit()
    return {"workerLeaseCleared": worker_cleared, "invitesRequeued": int(cleared_invites)}


def requeue_exhausted_invites(db: Session, *, limit: int = 50, clock=now) -> int:
    """Operator-reviewed requeue of still-valid EXHAUSTED invitations (bounded batch)."""
    t = utc(clock())
    rows = (
        db.query(Invite)
        .join(Case, Case.id == Invite.case_id)
        .filter(
            Invite.delivery_state == "EXHAUSTED",
            Invite.state == "OFFERED",
            Case.state == "VERIFIED",
            Case.expires > t,
        )
        .limit(max(1, min(200, limit)))
        .all()
    )
    for inv in rows:
        inv.delivery_state = "QUEUED"
        inv.delivery_attempts = 0
        inv.next_attempt_at = t
        inv.lease_owner = None
        inv.lease_expires_at = None
        inv.last_error_code = None
    db.commit()
    return len(rows)
