"""Add additive pregnancy care & maternity journey tables.

Revision ID: 0003_pregnancy_care_module
Revises: 0002_patient_family_auth_concurrency
Create Date: 2026-12-26
"""
from typing import Sequence, Union

from alembic import op

from app.models.pregnancy import (
    PregnancyKickSession,
    PregnancyProfile,
    PregnancySupplementLog,
    PregnancySymptomLog,
    PregnancyVisitLog,
)

revision: str = "0003_pregnancy_care_module"
down_revision: Union[str, None] = "0002_patient_family_auth_concurrency"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

PREGNANCY_TABLES = (
    PregnancyProfile.__table__,
    PregnancyVisitLog.__table__,
    PregnancySupplementLog.__table__,
    PregnancySymptomLog.__table__,
    PregnancyKickSession.__table__,
)


def upgrade() -> None:
    bind = op.get_bind()
    for table in PREGNANCY_TABLES:
        table.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    for table in reversed(PREGNANCY_TABLES):
        table.drop(bind=bind, checkfirst=True)
