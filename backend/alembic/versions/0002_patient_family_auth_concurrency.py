"""Add patient/family/auth/video tables, soft-delete columns, and appointment slot partial unique index.

Revision ID: 0002_patient_family_auth_concurrency
Revises: 0001_initial_postgis
Create Date: 2026-12-22
"""
from typing import Sequence, Union

from alembic import context, op
import sqlalchemy as sa
from sqlalchemy import inspect

from app.models.domain import (
    FamilyAccessPermission,
    MedicalDocument,
    Medicine,
    MedicineDoseLog,
    NotificationPreference,
    PasswordResetToken,
    RevokedToken,
    VideoConsultationSession,
)

revision: str = "0002_patient_family_auth_concurrency"
down_revision: Union[str, None] = "0001_initial_postgis"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _add_deleted_at_if_missing(table_name: str, existing_cols: set[str]) -> None:
    if "deleted_at" not in existing_cols:
        op.add_column(table_name, sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE alembic_version ALTER COLUMN version_num TYPE varchar(64)")
    offline = context.is_offline_mode()

    if offline:
        for tbl in ("users", "patients", "hospitals", "doctors"):
            op.add_column(tbl, sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    else:
        inspector = inspect(bind)
        existing_tables = set(inspector.get_table_names())
        for tbl in ("users", "patients", "hospitals", "doctors"):
            if tbl in existing_tables:
                cols = {c["name"] for c in inspector.get_columns(tbl)}
                _add_deleted_at_if_missing(tbl, cols)

        new_tables = [
            RevokedToken.__table__,
            PasswordResetToken.__table__,
            Medicine.__table__,
            MedicineDoseLog.__table__,
            MedicalDocument.__table__,
            FamilyAccessPermission.__table__,
            NotificationPreference.__table__,
            VideoConsultationSession.__table__,
        ]
        for table in new_tables:
            table.create(bind=bind, checkfirst=True)

        if "appointments" in existing_tables:
            existing_indexes = {idx["name"] for idx in inspector.get_indexes("appointments")}
            if "uq_appointments_active_doctor_slot" not in existing_indexes:
                op.create_index(
                    "uq_appointments_active_doctor_slot",
                    "appointments",
                    ["doctor_id", "appointment_date", "appointment_time"],
                    unique=True,
                    sqlite_where=sa.text("status != 'Cancelled'"),
                    postgresql_where=sa.text("status != 'Cancelled'"),
                )
        return

    # Offline DDL SQL generation path
    for table in (
        RevokedToken.__table__,
        PasswordResetToken.__table__,
        Medicine.__table__,
        MedicineDoseLog.__table__,
        MedicalDocument.__table__,
        FamilyAccessPermission.__table__,
        NotificationPreference.__table__,
        VideoConsultationSession.__table__,
    ):
        table.create(bind=bind, checkfirst=True)

    op.create_index(
        "uq_appointments_active_doctor_slot",
        "appointments",
        ["doctor_id", "appointment_date", "appointment_time"],
        unique=True,
        postgresql_where=sa.text("status != 'Cancelled'"),
    )


def downgrade() -> None:
    bind = op.get_bind()
    op.drop_index("uq_appointments_active_doctor_slot", table_name="appointments")
    for table in reversed(
        (
            RevokedToken.__table__,
            PasswordResetToken.__table__,
            Medicine.__table__,
            MedicineDoseLog.__table__,
            MedicalDocument.__table__,
            FamilyAccessPermission.__table__,
            NotificationPreference.__table__,
            VideoConsultationSession.__table__,
        )
    ):
        table.drop(bind=bind, checkfirst=True)
    for tbl in ("doctors", "hospitals", "patients", "users"):
        op.drop_column(tbl, "deleted_at")
