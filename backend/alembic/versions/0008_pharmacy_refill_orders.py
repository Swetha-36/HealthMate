"""Add pharmacy_partners, pharmacy_orders, and pharmacy_order_items tables.

Revision ID: 0008_pharmacy_refill_orders
Revises: 0007_telehealth_webrtc_and_chat
Create Date: 2026-12-26
"""
from typing import Sequence, Union

from sqlalchemy.orm import Session

from alembic import op
from app.models.pharmacy import PharmacyOrder, PharmacyOrderItem, PharmacyPartner

revision: str = "0008_pharmacy_refill_orders"
down_revision: Union[str, None] = "0007_telehealth_webrtc_and_chat"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

PHARMACY_TABLES = (
    PharmacyPartner.__table__,
    PharmacyOrder.__table__,
    PharmacyOrderItem.__table__,
)


def upgrade() -> None:
    bind = op.get_bind()
    for table in PHARMACY_TABLES:
        table.create(bind=bind, checkfirst=True)

    # Seed licensed partner pharmacies idempotently
    from app.services.pharmacy_service import ensure_partners_seeded

    with Session(bind=bind) as session:
        ensure_partners_seeded(session)
        session.commit()


def downgrade() -> None:
    bind = op.get_bind()
    for table in reversed(PHARMACY_TABLES):
        table.drop(bind=bind, checkfirst=True)
