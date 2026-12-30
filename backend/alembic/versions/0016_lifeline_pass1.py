"""Lifeline Pass 1: ER bed handover code and foreign-key constraints."""

import sqlalchemy as sa

from alembic import op

revision = "0016_lifeline_pass1"
down_revision = "0015_card_choices"
branch_labels = None
depends_on = None

# (table_name, constraint_name, local_cols, referred_table, referred_cols, ondelete)
LIFELINE_FKS = (
    ("lifeline_cases", "fk_lifeline_cases_bank", ["bank"], "hospitals", ["id"], None),
    ("lifeline_invites", "fk_lifeline_invites_case_id", ["case_id"], "lifeline_cases", ["id"], "CASCADE"),
    ("lifeline_bank_offers", "fk_lifeline_bank_offers_case_id", ["case_id"], "lifeline_cases", ["id"], "CASCADE"),
    ("lifeline_bank_offers", "fk_lifeline_bank_offers_bank", ["bank"], "hospitals", ["id"], None),
    ("lifeline_lots", "fk_lifeline_lots_pharmacy", ["pharmacy"], "pharmacy_partners", ["id"], None),
    ("lifeline_holds", "fk_lifeline_holds_lot", ["lot"], "lifeline_lots", ["id"], "CASCADE"),
    ("lifeline_rides", "fk_lifeline_rides_incident", ["incident"], "emergency_requests", ["id"], None),
)


def _has_fk(inspector, table_name, local_cols, referred_table):
    existing = inspector.get_foreign_keys(table_name)
    target_cols = tuple(local_cols)
    return any(
        tuple(fk.get("constrained_columns") or ()) == target_cols
        and fk.get("referred_table") == referred_table
        for fk in existing
    )


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    ride_cols = {c["name"] for c in inspector.get_columns("lifeline_rides")}
    if "handover_code" not in ride_cols:
        with op.batch_alter_table("lifeline_rides") as batch_op:
            batch_op.add_column(sa.Column("handover_code", sa.String(length=24), nullable=True))

    # Re-inspect before adding FKs so both 0015->0016 and base->0016 runs stay idempotent.
    inspector = sa.inspect(bind)
    for table_name, fk_name, local_cols, referred_table, referred_cols, ondelete in LIFELINE_FKS:
        if _has_fk(inspector, table_name, local_cols, referred_table):
            continue
        kwargs = {"ondelete": ondelete} if ondelete else {}
        with op.batch_alter_table(table_name) as batch_op:
            batch_op.create_foreign_key(fk_name, referred_table, local_cols, referred_cols, **kwargs)


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    for table_name, fk_name, _local_cols, _referred_table, _referred_cols, _ondelete in reversed(LIFELINE_FKS):
        existing_names = {fk.get("name") for fk in inspector.get_foreign_keys(table_name)}
        if fk_name in existing_names:
            with op.batch_alter_table(table_name) as batch_op:
                batch_op.drop_constraint(fk_name, type_="foreignkey")

    ride_cols = {c["name"] for c in inspector.get_columns("lifeline_rides")}
    if "handover_code" in ride_cols:
        with op.batch_alter_table("lifeline_rides") as batch_op:
            batch_op.drop_column("handover_code")
