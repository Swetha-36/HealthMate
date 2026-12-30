"""Add optional patient-selected Medical ID fields."""

import sqlalchemy as sa

from alembic import op

revision = "0015_card_choices"
down_revision = "0014_lifeline"
branch_labels = None
depends_on = None


def upgrade():
    cols = {c["name"] for c in sa.inspect(op.get_bind()).get_columns("patients")}
    if "qr_include_blood" not in cols:
        op.add_column("patients", sa.Column("qr_include_blood", sa.Boolean(), nullable=False, server_default=sa.true()))
    if "qr_medicine_ids" not in cols:
        op.add_column("patients", sa.Column("qr_medicine_ids", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("patients", "qr_medicine_ids")
    op.drop_column("patients", "qr_include_blood")
