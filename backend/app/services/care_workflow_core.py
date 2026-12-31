"""Shared Pass 5 authority, mutation-header, idempotency, event/outbox, and adapter helpers."""
import hashlib
import json
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Optional, Protocol

from fastapi import HTTPException, Request, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, UserRole
from app.models.care_workflows import (
    CareFacilityAssignment,
    WorkflowEvent,
    WorkflowIdempotencyKey,
    WorkflowOutbox,
)
from app.services.serializers import create_id

LAB_CAPABILITIES = frozenset({
    "LAB_ACCEPT",
    "LAB_ASSIGN_TECH",
    "LAB_COLLECT",
    "LAB_PROCESS",
    "LAB_RELEASE",
    "LAB_CORRECT",
    "LAB_REJECT",
})

PHARMACY_CAPABILITIES = frozenset({
    "PHARMACY_VERIFY",
    "PHARMACY_PACK",
    "PHARMACY_DISPATCH",
    "PHARMACY_DELIVER",
    "PHARMACY_REJECT",
    "PHARMACY_RECONCILE",
})


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def default_facility_tenant(facility_type: str, facility_id: str) -> str:
    """Deterministic UUIDv5 tenant identifier for seeded orgs when explicit tenant_id is unset."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"healthmate:{facility_type.lower()}:{facility_id}"))


@dataclass(frozen=True)
class MutationContext:
    idempotency_key: str
    correlation_id: str
    tenant_id: Optional[str]


def _parse_uuid(value: Optional[str], header_name: str, correlation_id: str) -> str:
    raw = (value or "").strip()
    try:
        parsed = uuid.UUID(raw)
        return str(parsed)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "INVALID_HEADER",
                "retryable": False,
                "correlation_id": correlation_id,
                "message": f"{header_name} must be a valid UUID.",
            },
        ) from exc


def extract_mutation_context(request: Request, *, require_idempotency: bool = True, require_tenant: bool = True) -> MutationContext:
    raw_corr = request.headers.get("x-correlation-id")
    if raw_corr:
        correlation_id = _parse_uuid(raw_corr, "X-Correlation-Id", "missing")
    elif require_idempotency:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "code": "MISSING_CORRELATION_ID",
                "retryable": False,
                "correlation_id": "missing",
                "message": "X-Correlation-Id UUID header is required.",
            },
        )
    else:
        correlation_id = str(uuid.uuid4())

    raw_idemp = request.headers.get("idempotency-key")
    if require_idempotency:
        idempotency_key = _parse_uuid(raw_idemp, "Idempotency-Key", correlation_id)
    else:
        idempotency_key = _parse_uuid(raw_idemp, "Idempotency-Key", correlation_id) if raw_idemp else str(uuid.uuid4())

    raw_tenant = request.headers.get("x-tenant-id")
    if require_tenant:
        tenant_id: Optional[str] = _parse_uuid(raw_tenant, "X-Tenant-Id", correlation_id)
    else:
        tenant_id = _parse_uuid(raw_tenant, "X-Tenant-Id", correlation_id) if raw_tenant else None

    return MutationContext(
        idempotency_key=idempotency_key,
        correlation_id=correlation_id,
        tenant_id=tenant_id,
    )


def parse_capabilities(raw: Optional[str]) -> set[str]:
    if not raw:
        return set()
    try:
        items = json.loads(raw)
        return {str(x).upper() for x in items if isinstance(x, str)}
    except Exception:
        return set()


def require_facility_assignment(
    db: Session,
    user: AuthPrincipal,
    *,
    facility_type: str,
    facility_id: str,
    required_capability: Optional[str] = None,
    supplied_tenant_id: Optional[str] = None,
    correlation_id: str = "none",
) -> CareFacilityAssignment:
    expected_role = UserRole.LAB_STAFF if facility_type == "LAB" else UserRole.PHARMACY_STAFF
    if user.role != expected_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "FORBIDDEN_ROLE",
                "retryable": False,
                "correlation_id": correlation_id,
                "message": "Not authorized for this facility workflow.",
            },
        )
    now = utcnow()
    row = (
        db.query(CareFacilityAssignment)
        .filter(
            CareFacilityAssignment.user_id == user.sub,
            CareFacilityAssignment.facility_type == facility_type,
            CareFacilityAssignment.facility_id == facility_id,
        )
        .first()
    )
    if (
        not row
        or not row.active
        or row.revoked_at is not None
        or (_as_utc(row.valid_from) is not None and _as_utc(row.valid_from) > now)  # type: ignore[operator]
        or (_as_utc(row.expires_at) is not None and _as_utc(row.expires_at) <= now)  # type: ignore[operator]
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "NO_ACTIVE_ASSIGNMENT",
                "retryable": False,
                "correlation_id": correlation_id,
                "message": "Active verified facility assignment required.",
            },
        )
    if supplied_tenant_id and supplied_tenant_id != row.tenant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "TENANT_MISMATCH",
                "retryable": False,
                "correlation_id": correlation_id,
                "message": "Tenant context does not match assigned organization.",
            },
        )
    if required_capability and required_capability.upper() not in parse_capabilities(row.capabilities_json):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "MISSING_CAPABILITY",
                "retryable": False,
                "correlation_id": correlation_id,
                "message": "Missing required workflow capability.",
            },
        )
    return row


def list_active_facility_assignments(
    db: Session,
    user: AuthPrincipal,
    facility_type: str,
) -> list[CareFacilityAssignment]:
    now = utcnow()
    rows = (
        db.query(CareFacilityAssignment)
        .filter(
            CareFacilityAssignment.user_id == user.sub,
            CareFacilityAssignment.facility_type == facility_type,
            CareFacilityAssignment.active.is_(True),
            CareFacilityAssignment.revoked_at.is_(None),
        )
        .all()
    )
    active: list[CareFacilityAssignment] = []
    for row in rows:
        vf = _as_utc(row.valid_from)
        exp = _as_utc(row.expires_at)
        if (vf is None or vf <= now) and (exp is None or exp > now):
            active.append(row)
    return active


def canonical_digest(payload: Any) -> str:
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def check_idempotency(
    db: Session,
    *,
    actor_id: str,
    tenant_id: str,
    command: str,
    resource_id: str,
    idempotency_key: str,
    payload_digest: str,
    correlation_id: str,
) -> Optional[tuple[int, dict[str, Any]]]:
    row = (
        db.query(WorkflowIdempotencyKey)
        .filter(
            WorkflowIdempotencyKey.actor_id == actor_id,
            WorkflowIdempotencyKey.tenant_id == tenant_id,
            WorkflowIdempotencyKey.command == command,
            WorkflowIdempotencyKey.resource_id == resource_id,
            WorkflowIdempotencyKey.idempotency_key == idempotency_key,
        )
        .first()
    )
    if not row:
        return None
    if row.payload_digest != payload_digest:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "IDEMPOTENCY_KEY_REUSED",
                "retryable": False,
                "correlation_id": correlation_id,
                "message": "Idempotency-Key was already used with a different request payload.",
            },
        )
    return row.status_code, json.loads(row.response_json or "{}")


def save_idempotency(
    db: Session,
    *,
    actor_id: str,
    tenant_id: str,
    command: str,
    resource_id: str,
    idempotency_key: str,
    payload_digest: str,
    status_code: int,
    response_body: dict[str, Any],
) -> None:
    try:
        with db.begin_nested():
            db.add(
                WorkflowIdempotencyKey(
                    id=create_id("idemp"),
                    actor_id=actor_id,
                    tenant_id=tenant_id,
                    command=command,
                    resource_id=resource_id,
                    idempotency_key=idempotency_key,
                    payload_digest=payload_digest,
                    status_code=status_code,
                    response_json=json.dumps(response_body),
                    created_at=utcnow(),
                )
            )
            db.flush()
    except IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "IDEMPOTENCY_RACE",
                "retryable": True,
                "correlation_id": "concurrent",
                "message": "Duplicate concurrent request detected. Retry with the same key.",
            },
        ) from exc


def raise_version_conflict(current_version: int, correlation_id: str, message: str = "Record version mismatch. Refresh and retry.") -> None:
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail={
            "code": "VERSION_CONFLICT",
            "retryable": True,
            "correlation_id": correlation_id,
            "current_version": current_version,
            "message": message,
        },
    )


def append_event_and_outbox(
    db: Session,
    *,
    tenant_id: str,
    aggregate_type: str,
    aggregate_id: str,
    action: str,
    previous_state: Optional[str],
    next_state: str,
    version: int,
    actor: AuthPrincipal,
    organization_id: Optional[str],
    correlation_id: str,
    evidence_ref: Optional[str] = None,
    summary: Optional[dict[str, Any]] = None,
    outbox_topic: Optional[str] = None,
    payload_ref: Optional[str] = None,
) -> WorkflowEvent:
    last_seq = (
        db.query(func.max(WorkflowEvent.sequence))
        .filter(
            WorkflowEvent.aggregate_type == aggregate_type,
            WorkflowEvent.aggregate_id == aggregate_id,
        )
        .scalar()
        or 0
    )
    seq = int(last_seq) + 1
    ev_id = str(uuid.uuid4())
    now = utcnow()
    event = WorkflowEvent(
        id=create_id("wfev"),
        event_id=ev_id,
        tenant_id=tenant_id,
        aggregate_type=aggregate_type,
        aggregate_id=aggregate_id,
        sequence=seq,
        action=action,
        previous_state=previous_state,
        next_state=next_state,
        version=version,
        actor_user_id=actor.sub,
        actor_role=actor.role.value,
        organization_id=organization_id,
        correlation_id=correlation_id,
        evidence_ref=evidence_ref,
        summary_json=json.dumps(summary or {}),
        occurred_at=now,
    )
    db.add(event)
    if outbox_topic:
        db.add(
            WorkflowOutbox(
                id=create_id("outb"),
                event_id=ev_id,
                tenant_id=tenant_id,
                topic=outbox_topic,
                aggregate_id=aggregate_id,
                sequence=seq,
                payload_ref=payload_ref or aggregate_id,
                correlation_id=correlation_id,
                schema_version="1",
                status="PENDING",
                attempts=0,
                max_attempts=5,
                next_attempt_at=now,
                created_at=now,
            )
        )
    return event


class DeliveryVerificationAdapter(Protocol):
    adapter_name: str

    def verify_delivery(self, *, order_id: str, delivery_event_id: str, evidence_ref: str) -> dict[str, Any]:
        ...


class TestFixtureDeliveryAdapter:
    """Deterministic test-only delivery verifier; disabled in staging/production."""

    adapter_name = "test_fixture"

    def verify_delivery(self, *, order_id: str, delivery_event_id: str, evidence_ref: str) -> dict[str, Any]:
        env = get_settings().environment
        if env in {"production", "staging"}:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Test delivery verification adapter is disabled outside local/test environments.",
            )
        if not evidence_ref.strip() or not delivery_event_id.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Delivery event ID and evidence reference are required.",
            )
        return {
            "verified": True,
            "adapter": self.adapter_name,
            "orderId": order_id,
            "deliveryEventId": delivery_event_id.strip(),
            "evidenceRef": evidence_ref.strip(),
            "verifiedAt": utcnow().isoformat(),
        }


class UnconfiguredLogisticsAdapter:
    """Fail-closed production adapter until a real logistics vendor contract is integrated."""

    adapter_name = "unconfigured_logistics"

    def verify_delivery(self, *, order_id: str, delivery_event_id: str, evidence_ref: str) -> dict[str, Any]:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Verified delivery logistics provider is not configured for this environment.",
        )


def get_delivery_adapter() -> DeliveryVerificationAdapter:
    if get_settings().environment in {"production", "staging"}:
        return UnconfiguredLogisticsAdapter()
    return TestFixtureDeliveryAdapter()
