"""Emergency Lifeline, independent of existing patient and order records."""

from alembic import op
from app.models.lifeline import TABLES

revision = "0014_lifeline"
down_revision = "0013_newborn_screening_ecosystem"
branch_labels = None
depends_on = None


def upgrade():
    for table in TABLES:
        table.create(bind=op.get_bind(), checkfirst=True)


def downgrade():
    for table in reversed(TABLES):
        table.drop(bind=op.get_bind(), checkfirst=True)
