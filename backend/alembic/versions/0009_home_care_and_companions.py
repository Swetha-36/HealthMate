"""Add care_providers, home_care_bookings, and care_shift_logs tables.

Revision ID: 0009_home_care_and_companions
Revises: 0008_pharmacy_refill_orders
Create Date: 2026-12-26
"""
from typing import Sequence, Union

from sqlalchemy.orm import Session

from alembic import op
from app.models.home_care import CareProvider, CareShiftLog, HomeCareBooking

revision: str = "0009_home_care_and_companions"
down_revision: Union[str, None] = "0008_pharmacy_refill_orders"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

HOME_CARE_TABLES = (
    CareProvider.__table__,
    HomeCareBooking.__table__,
    CareShiftLog.__table__,
)


def upgrade() -> None:
    bind = op.get_bind()
    for table in HOME_CARE_TABLES:
        table.create(bind=bind, checkfirst=True)

    from app.services.home_care_service import ensure_providers_seeded

    with Session(bind=bind) as session:
        ensure_providers_seeded(session)
        session.commit()


def downgrade() -> None:
    bind = op.get_bind()
    for table in reversed(HOME_CARE_TABLES):
        table.drop(bind=bind, checkfirst=True)
