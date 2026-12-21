"""Celery background tasks for SOS timeout escalation when REDIS_URL + CELERY_ENABLED are set."""
from typing import Optional

from celery import Celery

from app.core.config import get_settings
from app.models.domain import EmergencyRequest
from app.db.session import SessionLocal
from app.services.emergency_service import escalate_emergency_request

settings = get_settings()

celery_app = Celery(
    "healthmate_tasks",
    broker=settings.redis_url or "redis://localhost:6379/0",
    backend=settings.redis_url or "redis://localhost:6379/0",
)


@celery_app.task(name="healthmate.check_sos_escalation")
def check_sos_escalation(emergency_request_id: str) -> str:
    with SessionLocal() as db:
        sos = db.get(EmergencyRequest, emergency_request_id)
        if not sos or sos.status != "HOSPITAL_NOTIFIED":
            return "NOOP"
        escalate_emergency_request(
            db,
            sos,
            actor_user_id=None,
            actor_role="SYSTEM_ESCALATION",
            reason="Hospital response timeout elapsed without acceptance.",
        )
        return sos.status


def schedule_sos_escalation_check(emergency_request_id: str, countdown_seconds: Optional[int] = None) -> bool:
    cfg = get_settings()
    if not cfg.celery_enabled or not cfg.redis_url:
        return False
    delay = countdown_seconds if countdown_seconds is not None else cfg.sos_escalation_timeout_seconds
    try:
        check_sos_escalation.apply_async(args=[emergency_request_id], countdown=delay)
        return True
    except Exception:
        return False
