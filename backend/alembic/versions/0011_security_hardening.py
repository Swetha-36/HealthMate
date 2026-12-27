"""Add nullable password_changed_at column to users for session invalidation.

Revision ID: 0011_security_hardening
Revises: 0010_diagnostics_recovery_opd_queue
Create Date: 2026-12-27
"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "0011_security_hardening"
down_revision: Union[str, None] = "0010_diagnostics_recovery_opd_queue"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    cols = {c["name"] for c in sa.inspect(bind).get_columns("users")}
    if "password_changed_at" not in cols:
        op.add_column(
            "users",
            sa.Column("password_changed_at", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    cols = {c["name"] for c in sa.inspect(bind).get_columns("users")}
    if "password_changed_at" in cols:
        op.drop_column("users", "password_changed_at")
