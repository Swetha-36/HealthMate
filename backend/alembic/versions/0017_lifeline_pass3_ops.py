"""Lifeline Pass 3: durable push delivery metadata, worker leases, and bridge request log."""

import sqlalchemy as sa

from alembic import op

revision = "0017_lifeline_pass3_ops"
down_revision = "0016_lifeline_pass1"
branch_labels = None
depends_on = None

DONOR_COLS = (
    ("device_installation_id", sa.Column("device_installation_id", sa.String(length=64), nullable=True)),
    ("device_updated_at", sa.Column("device_updated_at", sa.DateTime(timezone=True), nullable=True)),
)

INVITE_COLS = (
    (
        "delivery_state",
        sa.Column(
            "delivery_state",
            sa.String(length=24),
            nullable=False,
            server_default="QUEUED",
        ),
    ),
    (
        "delivery_attempts",
        sa.Column("delivery_attempts", sa.Integer(), nullable=False, server_default="0"),
    ),
    ("next_attempt_at", sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=True)),
    ("lease_owner", sa.Column("lease_owner", sa.String(length=64), nullable=True)),
    ("lease_expires_at", sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=True)),
    ("provider_ticket_id", sa.Column("provider_ticket_id", sa.String(length=96), nullable=True)),
    ("last_error_code", sa.Column("last_error_code", sa.String(length=48), nullable=True)),
    ("receipt_checked_at", sa.Column("receipt_checked_at", sa.DateTime(timezone=True), nullable=True)),
)


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    donor_existing = {c["name"] for c in inspector.get_columns("lifeline_donors")}
    missing_donor = [col for name, col in DONOR_COLS if name not in donor_existing]
    if missing_donor:
        with op.batch_alter_table("lifeline_donors") as batch_op:
            for col in missing_donor:
                batch_op.add_column(col)

    invite_existing = {c["name"] for c in inspector.get_columns("lifeline_invites")}
    missing_invite = [col for name, col in INVITE_COLS if name not in invite_existing]
    if missing_invite:
        with op.batch_alter_table("lifeline_invites") as batch_op:
            for col in missing_invite:
                batch_op.add_column(col)

    if "lifeline_worker_state" not in tables:
        op.create_table(
            "lifeline_worker_state",
            sa.Column("name", sa.String(length=48), primary_key=True),
            sa.Column("owner_id", sa.String(length=64), nullable=True),
            sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_heartbeat_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_cycle_ok_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_error_code", sa.String(length=48), nullable=True),
            sa.Column("last_batch_sent", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("cycles_total", sa.Integer(), nullable=False, server_default="0"),
        )

    if "lifeline_bridge_requests" not in tables:
        op.create_table(
            "lifeline_bridge_requests",
            sa.Column("id", sa.String(length=64), primary_key=True),
            sa.Column("kind", sa.String(length=24), nullable=False),
            sa.Column("record_id", sa.String(length=64), nullable=False),
            sa.Column("caller_ref", sa.String(length=64), nullable=False),
            sa.Column("idempotency_key", sa.String(length=80), nullable=False, unique=True),
            sa.Column("provider_ref", sa.String(length=96), nullable=True),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="REQUESTED"),
            sa.Column("error_code", sa.String(length=48), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index(
            "ix_lifeline_bridge_requests_record_id",
            "lifeline_bridge_requests",
            ["record_id"],
        )
        op.create_index(
            "ix_lifeline_bridge_requests_status",
            "lifeline_bridge_requests",
            ["status"],
        )

    # Ensure index exists on delivery_state for fair bounded polling
    invite_indexes = {idx["name"] for idx in sa.inspect(bind).get_indexes("lifeline_invites")}
    if "ix_lifeline_invites_delivery_state" not in invite_indexes:
        op.create_index(
            "ix_lifeline_invites_delivery_state",
            "lifeline_invites",
            ["delivery_state"],
        )


def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "lifeline_bridge_requests" in tables:
        idx_names = {idx["name"] for idx in inspector.get_indexes("lifeline_bridge_requests")}
        if "ix_lifeline_bridge_requests_status" in idx_names:
            op.drop_index("ix_lifeline_bridge_requests_status", table_name="lifeline_bridge_requests")
        if "ix_lifeline_bridge_requests_record_id" in idx_names:
            op.drop_index("ix_lifeline_bridge_requests_record_id", table_name="lifeline_bridge_requests")
        op.drop_table("lifeline_bridge_requests")

    if "lifeline_worker_state" in tables:
        op.drop_table("lifeline_worker_state")

    invite_indexes = {idx["name"] for idx in inspector.get_indexes("lifeline_invites")}
    if "ix_lifeline_invites_delivery_state" in invite_indexes:
        op.drop_index("ix_lifeline_invites_delivery_state", table_name="lifeline_invites")

    invite_existing = {c["name"] for c in inspector.get_columns("lifeline_invites")}
    drop_invite = [name for name, _ in reversed(INVITE_COLS) if name in invite_existing]
    if drop_invite:
        with op.batch_alter_table("lifeline_invites") as batch_op:
            for name in drop_invite:
                batch_op.drop_column(name)

    donor_existing = {c["name"] for c in inspector.get_columns("lifeline_donors")}
    drop_donor = [name for name, _ in reversed(DONOR_COLS) if name in donor_existing]
    if drop_donor:
        with op.batch_alter_table("lifeline_donors") as batch_op:
            for name in drop_donor:
                batch_op.drop_column(name)
