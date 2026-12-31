"""Dedicated privacy, assurance and session state. No changes to existing records."""

from alembic import op
import sqlalchemy as sa

revision = "0019_privacy"
down_revision = "0018_ecosystem"
branch_labels = None
depends_on = None


def upgrade():
    # Historical bootstrap migrations can already have created current metadata.
    existing = set(sa.inspect(op.get_bind()).get_table_names())
    if "login_sessions" not in existing:
        op.create_table(
            "login_sessions",
            sa.Column("subject", sa.String(length=64), nullable=False),
            sa.Column("token_hash", sa.String(length=64), nullable=False),
            sa.Column("expires", sa.DateTime(timezone=True), nullable=False),
            sa.Column("revoked", sa.Boolean(), nullable=False),
            sa.Column("mfa", sa.Boolean(), nullable=False),
            sa.Column("scope", sa.String(length=64), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_login_sessions")),
            sa.UniqueConstraint("token_hash"),
        )
        op.create_index(op.f("ix_login_sessions_subject"), "login_sessions", ["subject"], unique=False)
    if "privacy_authorities" not in existing:
        op.create_table(
            "privacy_authorities",
            sa.Column("subject", sa.String(length=64), nullable=False),
            sa.Column("case_id", sa.String(length=64), nullable=False),
            sa.Column("kind", sa.String(length=32), nullable=False),
            sa.Column("evidence", sa.Text(), nullable=False),
            sa.Column("valid_until", sa.DateTime(timezone=True), nullable=False),
            sa.Column("revoked", sa.Boolean(), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_privacy_authorities")),
            sa.UniqueConstraint("case_id"),
        )
        op.create_index(
            op.f("ix_privacy_authorities_subject"), "privacy_authorities", ["subject"], unique=False
        )
    if "privacy_cases" not in existing:
        op.create_table(
            "privacy_cases",
            sa.Column("subject", sa.String(length=64), nullable=False),
            sa.Column("kind", sa.String(length=40), nullable=False),
            sa.Column("status", sa.String(length=30), nullable=False),
            sa.Column("details", sa.Text(), nullable=True),
            sa.Column("response", sa.Text(), nullable=True),
            sa.Column("due", sa.DateTime(timezone=True), nullable=False),
            sa.Column("closed", sa.DateTime(timezone=True), nullable=True),
            sa.Column("hold", sa.Boolean(), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_privacy_cases")),
        )
        op.create_index(op.f("ix_privacy_cases_status"), "privacy_cases", ["status"], unique=False)
        op.create_index(op.f("ix_privacy_cases_subject"), "privacy_cases", ["subject"], unique=False)
    if "privacy_choices" not in existing:
        op.create_table(
            "privacy_choices",
            sa.Column("subject", sa.String(length=64), nullable=False),
            sa.Column("purpose", sa.String(length=64), nullable=False),
            sa.Column("granted", sa.Boolean(), nullable=False),
            sa.Column("version", sa.Integer(), nullable=False),
            sa.Column("notice", sa.String(length=64), nullable=False),
            sa.Column("language", sa.String(length=8), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_privacy_choices")),
            sa.UniqueConstraint("subject", "purpose", name=op.f("uq_privacy_choices_subject")),
        )
        op.create_index(op.f("ix_privacy_choices_subject"), "privacy_choices", ["subject"], unique=False)
    if "privacy_events" not in existing:
        op.create_table(
            "privacy_events",
            sa.Column("subject", sa.String(length=64), nullable=False),
            sa.Column("actor", sa.String(length=64), nullable=False),
            sa.Column("action", sa.String(length=64), nullable=False),
            sa.Column("purpose", sa.String(length=64), nullable=False),
            sa.Column("recipient", sa.String(length=120), nullable=True),
            sa.Column("evidence", sa.Text(), nullable=True),
            sa.Column("request_key", sa.String(length=80), nullable=True),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_privacy_events")),
            sa.UniqueConstraint("request_key"),
        )
        op.create_index(op.f("ix_privacy_events_subject"), "privacy_events", ["subject"], unique=False)
    if "privacy_incidents" not in existing:
        op.create_table(
            "privacy_incidents",
            sa.Column("reference", sa.String(length=80), nullable=False),
            sa.Column("discovered", sa.DateTime(timezone=True), nullable=False),
            sa.Column("cert_required", sa.Boolean(), nullable=False),
            sa.Column("board_initial", sa.DateTime(timezone=True), nullable=True),
            sa.Column("individuals", sa.DateTime(timezone=True), nullable=True),
            sa.Column("detailed", sa.DateTime(timezone=True), nullable=True),
            sa.Column("cert", sa.DateTime(timezone=True), nullable=True),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_privacy_incidents")),
            sa.UniqueConstraint("reference"),
        )
    if "staff_factors" not in existing:
        op.create_table(
            "staff_factors",
            sa.Column("subject", sa.String(length=64), nullable=False),
            sa.Column("encrypted", sa.Text(), nullable=False),
            sa.Column("last_counter", sa.Integer(), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_staff_factors")),
            sa.UniqueConstraint("subject"),
        )
        # ### end Alembic commands ###


def downgrade():
    # Keep security evidence and live revocations on application rollback.
    pass
