"""Add extended demo feature tables (taxonomy, childcare, services, preferences, search history).

Revision ID: 0004_extended_demo_features
Revises: 0003_pregnancy_care_module
Create Date: 2026-12-26
"""
from typing import Sequence, Union

from alembic import op

from app.models.extended_features import (
    ChildcareAppointment,
    ChildcareOtcMedication,
    ChildcarePreference,
    ChildcareVaccineReview,
    ChildhoodVaccine,
    MedicalDomain,
    MedicalSpecialty,
    MedicineReminderSetting,
    PatientRecentSearch,
    PediatricDoctor,
    PediatricHospital,
    PediatricProblem,
    ServiceCategory,
    ServiceInquiry,
    ServiceItem,
)

revision: str = "0004_extended_demo_features"
down_revision: Union[str, None] = "0003_pregnancy_care_module"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

EXTENDED_TABLES = (
    MedicalDomain.__table__,
    MedicalSpecialty.__table__,
    PediatricHospital.__table__,
    PediatricDoctor.__table__,
    PediatricProblem.__table__,
    ChildcareOtcMedication.__table__,
    ChildhoodVaccine.__table__,
    ChildcarePreference.__table__,
    ChildcareVaccineReview.__table__,
    ChildcareAppointment.__table__,
    ServiceCategory.__table__,
    ServiceItem.__table__,
    ServiceInquiry.__table__,
    PatientRecentSearch.__table__,
    MedicineReminderSetting.__table__,
)


def upgrade() -> None:
    bind = op.get_bind()
    for table in EXTENDED_TABLES:
        table.create(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    for table in reversed(EXTENDED_TABLES):
        table.drop(bind=bind, checkfirst=True)
