"""Add healthcare services, blood bank/inventory/donors, caretakers, ambulance bookings, and admin tables.

Revision ID: 0003_healthcare_ecosystem
Revises: 0002_patient_family_auth_concurrency
Create Date: 2026-12-22
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

from app.models.domain import (
    AdminAnnouncement,
    AmbulanceBooking,
    BloodBank,
    BloodDonor,
    BloodInventory,
    BloodRequest,
    BloodRequestResponse,
    Caretaker,
    CaretakerBooking,
    HealthcareService,
    PaymentTransaction,
    ProviderReview,
    ServiceBooking,
    ServiceProvider,
    UserComplaint,
)

revision: str = "0003_healthcare_ecosystem"
down_revision: Union[str, None] = "0002_patient_family_auth_concurrency"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NEW_TABLES = (
    ServiceProvider.__table__,
    HealthcareService.__table__,
    ServiceBooking.__table__,
    ProviderReview.__table__,
    PaymentTransaction.__table__,
    BloodBank.__table__,
    BloodInventory.__table__,
    BloodDonor.__table__,
    BloodRequest.__table__,
    BloodRequestResponse.__table__,
    Caretaker.__table__,
    CaretakerBooking.__table__,
    AmbulanceBooking.__table__,
    AdminAnnouncement.__table__,
    UserComplaint.__table__,
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    existing_tables = set(inspector.get_table_names())

    if "users" in existing_tables:
        cols = {c["name"] for c in inspector.get_columns("users")}
        for col_name in ("linked_blood_bank_id", "linked_caretaker_id", "linked_provider_id"):
            if col_name not in cols:
                op.add_column("users", sa.Column(col_name, sa.String(length=64), nullable=True))

        if bind.dialect.name == "postgresql":
            op.execute("ALTER TABLE users DROP CONSTRAINT IF EXISTS valid_user_role")
            op.execute(
                "ALTER TABLE users ADD CONSTRAINT valid_user_role CHECK ("
                "role IN ('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'AMBULANCE_STAFF', "
                "'BLOOD_BANK_STAFF', 'CARETAKER', 'SERVICE_PROVIDER', 'NURSE', "
                "'PHYSIOTHERAPIST', 'LAB_STAFF', 'PHARMACY_STAFF', "
                "'SUPER_ADMIN', 'OPERATIONS_ADMIN', 'VERIFICATION_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_ADMIN'))"
            )

    for tbl in NEW_TABLES:
        tbl.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    for tbl in reversed(NEW_TABLES):
        tbl.drop(bind=bind, checkfirst=True)

    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE users DROP CONSTRAINT IF EXISTS valid_user_role")
        op.execute(
            "ALTER TABLE users ADD CONSTRAINT valid_user_role CHECK ("
            "role IN ('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'AMBULANCE_STAFF'))"
        )

    for col_name in ("linked_provider_id", "linked_caretaker_id", "linked_blood_bank_id"):
        op.drop_column("users", col_name)
