"""Add additive vital_readings table for Vitals & Biomarker Trend Hub.

Revision ID: 0005_vitals_readings
Revises: 0004_extended_demo_features
Create Date: 2026-12-26
"""
from typing import Sequence, Union

from alembic import op

from app.models.vitals import VitalReading

revision: str = "0005_vitals_readings"
down_revision: Union[str, None] = "0004_extended_demo_features"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    VitalReading.__table__.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    VitalReading.__table__.drop(bind=bind, checkfirst=True)
