"""Add multi-system medical ecosystem tables and additive doctor/hospital columns.

Revision ID: 0012_multi_system_medical_ecosystem
Revises: 0011_security_hardening
Create Date: 2026-12-27
"""
from typing import Sequence, Union

import sqlalchemy as sa
from sqlalchemy.orm import Session

from alembic import op
from app.models.medical_systems import MedicalSystem, MedicalSystemRole

revision: str = "0012_multi_system_medical_ecosystem"
down_revision: Union[str, None] = "0011_security_hardening"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = (MedicalSystem.__table__, MedicalSystemRole.__table__)

DOCTOR_COLUMNS = (
    ("medical_system_key", sa.Column("medical_system_key", sa.String(32), nullable=False, server_default="allopathy")),
    ("role_key", sa.Column("role_key", sa.String(64), nullable=True)),
    ("degree_qualification", sa.Column("degree_qualification", sa.String(140), nullable=True)),
    ("registration_council", sa.Column("registration_council", sa.String(120), nullable=True)),
    ("registration_number", sa.Column("registration_number", sa.String(80), nullable=True)),
    ("languages_json", sa.Column("languages_json", sa.Text(), nullable=True)),
    ("role_summary", sa.Column("role_summary", sa.Text(), nullable=True)),
    ("treats_keywords_json", sa.Column("treats_keywords_json", sa.Text(), nullable=True)),
)

HOSPITAL_COLUMNS = (
    ("facility_type", sa.Column("facility_type", sa.String(64), nullable=False, server_default="Multi-Specialty Hospital")),
    ("supported_systems_json", sa.Column("supported_systems_json", sa.Text(), nullable=True)),
)


def upgrade() -> None:
    bind = op.get_bind()
    for table in TABLES:
        table.create(bind=bind, checkfirst=True)

    inspector = sa.inspect(bind)
    doc_cols = {c["name"] for c in inspector.get_columns("doctors")}
    for name, col in DOCTOR_COLUMNS:
        if name not in doc_cols:
            op.add_column("doctors", col)

    hosp_cols = {c["name"] for c in inspector.get_columns("hospitals")}
    for name, col in HOSPITAL_COLUMNS:
        if name not in hosp_cols:
            op.add_column("hospitals", col)

    from app.services.medical_systems_seed import seed_multi_system_ecosystem

    with Session(bind=bind) as session:
        seed_multi_system_ecosystem(session)
        session.commit()


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    hosp_cols = {c["name"] for c in inspector.get_columns("hospitals")}
    for name, _col in reversed(HOSPITAL_COLUMNS):
        if name in hosp_cols:
            op.drop_column("hospitals", name)

    doc_cols = {c["name"] for c in inspector.get_columns("doctors")}
    for name, _col in reversed(DOCTOR_COLUMNS):
        if name in doc_cols:
            op.drop_column("doctors", name)

    for table in reversed(TABLES):
        table.drop(bind=bind, checkfirst=True)
