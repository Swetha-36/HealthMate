"""Add consultation_messages and consultation_call_events tables for WebRTC telehealth & chat.

Revision ID: 0007_telehealth_webrtc_and_chat
Revises: 0006_medicine_refill_stock
Create Date: 2026-12-26
"""
from typing import Sequence, Union

from alembic import op

from app.models.domain import ConsultationCallEvent, ConsultationMessage

revision: str = "0007_telehealth_webrtc_and_chat"
down_revision: Union[str, None] = "0006_medicine_refill_stock"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TELEHEALTH_TABLES = (
    ConsultationMessage.__table__,
    ConsultationCallEvent.__table__,
)


def upgrade() -> None:
    bind = op.get_bind()
    for table in TELEHEALTH_TABLES:
        table.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    for table in reversed(TELEHEALTH_TABLES):
        table.drop(bind=bind, checkfirst=True)
