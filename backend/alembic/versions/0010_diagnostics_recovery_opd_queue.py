"""Add diagnostic_labs, diagnostic_bookings, recovery_plans, and opd_queue_states tables.

Revision ID: 0010_diagnostics_recovery_opd_queue
Revises: 0009_home_care_and_companions
Create Date: 2026-12-26
"""
from typing import Sequence, Union

from sqlalchemy.orm import Session

from alembic import op
from app.models.diagnostics_recovery import (
    DiagnosticBooking,
    DiagnosticLab,
    OpdQueueState,
    RecoveryPlan,
)

revision: str = "0010_diagnostics_recovery_opd_queue"
down_revision: Union[str, None] = "0009_home_care_and_companions"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = (
    DiagnosticLab.__table__,
    DiagnosticBooking.__table__,
    RecoveryPlan.__table__,
    OpdQueueState.__table__,
)


def upgrade() -> None:
    bind = op.get_bind()
    for table in TABLES:
        table.create(bind=bind, checkfirst=True)

    from app.services.diagnostics_recovery_service import ensure_labs_seeded

    with Session(bind=bind) as session:
        ensure_labs_seeded(session)
        session.commit()


def downgrade() -> None:
    bind = op.get_bind()
    for table in reversed(TABLES):
        table.drop(bind=bind, checkfirst=True)
