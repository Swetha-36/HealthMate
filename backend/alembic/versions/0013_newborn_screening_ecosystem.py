"""Add Newborn Screening (NBS), Neonatal Jaundice & Birth-Condition tables.

Revision ID: 0013_newborn_screening_ecosystem
Revises: 0012_multi_system_medical_ecosystem
Create Date: 2026-12-28
"""
from typing import Sequence, Union

from alembic import op
from app.models.newborn_screening import (
    NewbornProfile,
    NewbornScreeningRecord,
    NewbornStoolCheck,
)

revision: str = "0013_newborn_screening_ecosystem"
down_revision: Union[str, None] = "0012_multi_system_medical_ecosystem"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = (
    NewbornProfile.__table__,
    NewbornScreeningRecord.__table__,
    NewbornStoolCheck.__table__,
)


def upgrade() -> None:
    bind = op.get_bind()
    for table in TABLES:
        table.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    for table in reversed(TABLES):
        table.drop(bind=bind, checkfirst=True)
