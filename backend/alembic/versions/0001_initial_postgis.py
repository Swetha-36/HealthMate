"""Initial HealthMate PostgreSQL + PostGIS schema.

Revision ID: 0001_initial_postgis
Revises:
Create Date: 2026-12-21
"""
from typing import Sequence, Union

from alembic import op

from app.db.base import Base
import app.models.domain  # noqa: F401

revision: str = "0001_initial_postgis"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)
