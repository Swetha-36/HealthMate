"""Add nullable pills_remaining and refill_threshold columns to medicines.

Revision ID: 0006_medicine_refill_stock
Revises: 0005_vitals_readings
Create Date: 2026-12-26
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0006_medicine_refill_stock"
down_revision: Union[str, None] = "0005_vitals_readings"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "medicines" not in inspector.get_table_names():
        return
    cols = {col["name"] for col in inspector.get_columns("medicines")}
    if "pills_remaining" not in cols:
        op.add_column("medicines", sa.Column("pills_remaining", sa.Integer(), nullable=True))
    if "refill_threshold" not in cols:
        op.add_column(
            "medicines",
            sa.Column("refill_threshold", sa.Integer(), nullable=True, server_default="5"),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "medicines" not in inspector.get_table_names():
        return
    cols = {col["name"] for col in inspector.get_columns("medicines")}
    with op.batch_alter_table("medicines") as batch_op:
        if "refill_threshold" in cols:
            batch_op.drop_column("refill_threshold")
        if "pills_remaining" in cols:
            batch_op.drop_column("pills_remaining")
