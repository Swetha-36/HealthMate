"""Restore provider workflows without modifying existing clinical records."""

import sqlalchemy as sa
from alembic import op

revision = "0018_ecosystem"
down_revision = "0017_lifeline_pass3_ops"
branch_labels = None
depends_on = None

ROLE_CHECK = "role IN ('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'AMBULANCE_STAFF', 'BLOOD_BANK_STAFF', 'CARETAKER', 'SERVICE_PROVIDER', 'NURSE', 'PHYSIOTHERAPIST', 'LAB_STAFF', 'PHARMACY_STAFF', 'SUPER_ADMIN', 'OPERATIONS_ADMIN', 'VERIFICATION_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_ADMIN')"


def upgrade():
    connection = op.get_bind()
    schema = sa.inspect(connection)
    existing = set(schema.get_table_names())
    columns = {c["name"] for c in schema.get_columns("users")}
    for col in ("linked_provider_id", "linked_blood_bank_id", "linked_caretaker_id"):
        if col not in columns:
            op.add_column("users", sa.Column(col, sa.String(64), nullable=True))

    # Some legacy installations have both named variants of this constraint.
    old = [
        c["name"]
        for c in schema.get_check_constraints("users")
        if c["name"] in {"ck_users_valid_user_role", "valid_user_role"} and "SUPER_ADMIN" not in c["sqltext"]
    ]
    if old:
        # SQLite needs a table copy for CHECK changes. Refuse to run if this could
        # cascade to children or discard custom triggers. No changes to FK policy.
        if connection.dialect.name == "sqlite":
            if (
                connection.exec_driver_sql("PRAGMA foreign_keys").scalar()
                or connection.exec_driver_sql(
                    "SELECT count(*) FROM sqlite_master WHERE type='trigger' AND tbl_name='users'"
                ).scalar()
            ):
                raise RuntimeError("A reviewed offline SQLite role migration is required")
        with op.batch_alter_table("users") as batch:
            for name in old:
                batch.drop_constraint(op.f(name), type_="check")
            batch.create_check_constraint(op.f(old[0]), ROLE_CHECK)

    if "admin_announcements" not in existing:
        op.create_table(
            "admin_announcements",
            sa.Column("title", sa.Text(), nullable=False),
            sa.Column("body", sa.Text(), nullable=False),
            sa.Column("target_audience", sa.Text(), nullable=False),
            sa.Column("created_by_user_id", sa.String(length=64), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_admin_announcements")),
        )
        op.create_index(
            op.f("ix_admin_announcements_created_by_user_id"),
            "admin_announcements",
            ["created_by_user_id"],
            unique=False,
        )

    if "ambulance_bookings" not in existing:
        op.create_table(
            "ambulance_bookings",
            sa.Column("booking_code", sa.Text(), nullable=False),
            sa.Column("patient_id", sa.String(length=64), nullable=False),
            sa.Column("patient_name", sa.Text(), nullable=False),
            sa.Column("ambulance_id", sa.String(length=64), nullable=True),
            sa.Column("ambulance_type", sa.Text(), nullable=False),
            sa.Column("pickup_address", sa.Text(), nullable=False),
            sa.Column("destination_address", sa.Text(), nullable=False),
            sa.Column("pickup_latitude", sa.Float(), nullable=True),
            sa.Column("pickup_longitude", sa.Float(), nullable=True),
            sa.Column("scheduled_at", sa.Text(), nullable=True),
            sa.Column("contact_phone", sa.Text(), nullable=False),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("estimated_fee", sa.Float(), nullable=False),
            sa.Column("status", sa.Text(), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_ambulance_bookings")),
        )
        op.create_index(
            op.f("ix_ambulance_bookings_ambulance_id"), "ambulance_bookings", ["ambulance_id"], unique=False
        )
        op.create_index(
            op.f("ix_ambulance_bookings_patient_id"), "ambulance_bookings", ["patient_id"], unique=False
        )

    if "blood_banks" not in existing:
        op.create_table(
            "blood_banks",
            sa.Column("staff_user_id", sa.String(length=64), nullable=True),
            sa.Column("hospital_id", sa.String(length=64), nullable=True),
            sa.Column("name", sa.Text(), nullable=False),
            sa.Column("license_number", sa.Text(), nullable=False),
            sa.Column("license_document_uri", sa.Text(), nullable=True),
            sa.Column("verification_status", sa.Text(), nullable=False),
            sa.Column("address", sa.Text(), nullable=False),
            sa.Column("city", sa.Text(), nullable=False),
            sa.Column("area", sa.Text(), nullable=True),
            sa.Column("phone", sa.Text(), nullable=False),
            sa.Column("operating_hours", sa.Text(), nullable=False),
            sa.Column("latitude", sa.Float(), nullable=False),
            sa.Column("longitude", sa.Float(), nullable=False),
            sa.Column("location", sa.Text(), nullable=True),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_blood_banks")),
        )
        op.create_index(op.f("ix_blood_banks_hospital_id"), "blood_banks", ["hospital_id"], unique=False)
        op.create_index(op.f("ix_blood_banks_staff_user_id"), "blood_banks", ["staff_user_id"], unique=False)

    if "blood_donors" not in existing:
        op.create_table(
            "blood_donors",
            sa.Column("user_id", sa.String(length=64), nullable=False),
            sa.Column("display_name", sa.Text(), nullable=False),
            sa.Column("blood_group", sa.Text(), nullable=False),
            sa.Column("city", sa.Text(), nullable=False),
            sa.Column("approximate_area", sa.Text(), nullable=True),
            sa.Column("latitude", sa.Float(), nullable=True),
            sa.Column("longitude", sa.Float(), nullable=True),
            sa.Column("available", sa.Boolean(), nullable=False),
            sa.Column("hide_exact_address", sa.Boolean(), nullable=False),
            sa.Column("allow_direct_requests", sa.Boolean(), nullable=False),
            sa.Column("eligibility_status", sa.Text(), nullable=False),
            sa.Column("donation_count", sa.Integer(), nullable=False),
            sa.Column("last_donated_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_blood_donors")),
        )
        op.create_index(op.f("ix_blood_donors_user_id"), "blood_donors", ["user_id"], unique=True)

    if "blood_inventory" not in existing:
        op.create_table(
            "blood_inventory",
            sa.Column("blood_bank_id", sa.String(length=64), nullable=False),
            sa.Column("blood_group", sa.Text(), nullable=False),
            sa.Column("component", sa.Text(), nullable=False),
            sa.Column("units_available", sa.Integer(), nullable=False),
            sa.Column("availability_status", sa.Text(), nullable=False),
            sa.Column("last_verified_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_by_user_id", sa.String(length=64), nullable=True),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.CheckConstraint("units_available >= 0", name=op.f("ck_blood_inventory_nonnegative_units")),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_blood_inventory")),
            sa.UniqueConstraint(
                "blood_bank_id", "blood_group", "component", name=op.f("uq_blood_inventory_blood_bank_id")
            ),
        )
        op.create_index(
            op.f("ix_blood_inventory_blood_bank_id"), "blood_inventory", ["blood_bank_id"], unique=False
        )
        op.create_index(
            op.f("ix_blood_inventory_updated_by_user_id"),
            "blood_inventory",
            ["updated_by_user_id"],
            unique=False,
        )

    if "blood_request_responses" not in existing:
        op.create_table(
            "blood_request_responses",
            sa.Column("blood_request_id", sa.String(length=64), nullable=False),
            sa.Column("responder_type", sa.Text(), nullable=False),
            sa.Column("responder_id", sa.String(length=64), nullable=False),
            sa.Column("decision", sa.Text(), nullable=False),
            sa.Column("note", sa.Text(), nullable=True),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_blood_request_responses")),
        )
        op.create_index(
            op.f("ix_blood_request_responses_blood_request_id"),
            "blood_request_responses",
            ["blood_request_id"],
            unique=False,
        )
        op.create_index(
            op.f("ix_blood_request_responses_responder_id"),
            "blood_request_responses",
            ["responder_id"],
            unique=False,
        )

    if "blood_requests" not in existing:
        op.create_table(
            "blood_requests",
            sa.Column("request_code", sa.Text(), nullable=False),
            sa.Column("requester_user_id", sa.String(length=64), nullable=False),
            sa.Column("patient_name", sa.Text(), nullable=False),
            sa.Column("blood_group", sa.Text(), nullable=False),
            sa.Column("component", sa.Text(), nullable=False),
            sa.Column("quantity_units", sa.Integer(), nullable=False),
            sa.Column("hospital_name", sa.Text(), nullable=False),
            sa.Column("location_text", sa.Text(), nullable=False),
            sa.Column("urgency", sa.Text(), nullable=False),
            sa.Column("contact_phone", sa.Text(), nullable=False),
            sa.Column("target_blood_bank_id", sa.String(length=64), nullable=True),
            sa.Column("status", sa.Text(), nullable=False),
            sa.Column("facility_response_note", sa.Text(), nullable=True),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_blood_requests")),
        )
        op.create_index(
            op.f("ix_blood_requests_requester_user_id"), "blood_requests", ["requester_user_id"], unique=False
        )
        op.create_index(
            op.f("ix_blood_requests_target_blood_bank_id"),
            "blood_requests",
            ["target_blood_bank_id"],
            unique=False,
        )

    if "caretaker_bookings" not in existing:
        op.create_table(
            "caretaker_bookings",
            sa.Column("booking_code", sa.Text(), nullable=False),
            sa.Column("caretaker_id", sa.String(length=64), nullable=False),
            sa.Column("requester_user_id", sa.String(length=64), nullable=False),
            sa.Column("patient_id", sa.String(length=64), nullable=False),
            sa.Column("patient_name", sa.Text(), nullable=False),
            sa.Column("category", sa.Text(), nullable=False),
            sa.Column("arrangement", sa.Text(), nullable=False),
            sa.Column("booking_date", sa.Text(), nullable=False),
            sa.Column("start_time", sa.Text(), nullable=False),
            sa.Column("duration_label", sa.Text(), nullable=False),
            sa.Column("service_address", sa.Text(), nullable=False),
            sa.Column("care_instructions", sa.Text(), nullable=True),
            sa.Column("price", sa.Float(), nullable=False),
            sa.Column("status", sa.Text(), nullable=False),
            sa.Column("checked_in_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("checked_out_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("feedback_rating", sa.Integer(), nullable=True),
            sa.Column("feedback_comment", sa.Text(), nullable=True),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_caretaker_bookings")),
        )
        op.create_index(
            op.f("ix_caretaker_bookings_caretaker_id"), "caretaker_bookings", ["caretaker_id"], unique=False
        )
        op.create_index(
            op.f("ix_caretaker_bookings_patient_id"), "caretaker_bookings", ["patient_id"], unique=False
        )
        op.create_index(
            op.f("ix_caretaker_bookings_requester_user_id"),
            "caretaker_bookings",
            ["requester_user_id"],
            unique=False,
        )

    if "caretakers" not in existing:
        op.create_table(
            "caretakers",
            sa.Column("user_id", sa.String(length=64), nullable=True),
            sa.Column("full_name", sa.Text(), nullable=False),
            sa.Column("photo_uri", sa.Text(), nullable=True),
            sa.Column("categories", sa.JSON(), nullable=False),
            sa.Column("languages", sa.JSON(), nullable=False),
            sa.Column("qualifications", sa.Text(), nullable=False),
            sa.Column("experience_years", sa.Integer(), nullable=False),
            sa.Column("city", sa.Text(), nullable=False),
            sa.Column("service_area", sa.Text(), nullable=False),
            sa.Column("latitude", sa.Float(), nullable=False),
            sa.Column("longitude", sa.Float(), nullable=False),
            sa.Column("hourly_rate", sa.Float(), nullable=False),
            sa.Column("daily_rate", sa.Float(), nullable=False),
            sa.Column("night_shift_rate", sa.Float(), nullable=False),
            sa.Column("monthly_rate", sa.Float(), nullable=False),
            sa.Column("identity_verified", sa.Boolean(), nullable=False),
            sa.Column("background_verified", sa.Boolean(), nullable=False),
            sa.Column("verification_status", sa.Text(), nullable=False),
            sa.Column("available", sa.Boolean(), nullable=False),
            sa.Column("rating", sa.Float(), nullable=False),
            sa.Column("review_count", sa.Integer(), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_caretakers")),
        )
        op.create_index(op.f("ix_caretakers_user_id"), "caretakers", ["user_id"], unique=False)

    if "healthcare_services" not in existing:
        op.create_table(
            "healthcare_services",
            sa.Column("provider_id", sa.String(length=64), nullable=False),
            sa.Column("category", sa.Text(), nullable=False),
            sa.Column("name", sa.Text(), nullable=False),
            sa.Column("description", sa.Text(), nullable=False),
            sa.Column("price", sa.Float(), nullable=False),
            sa.Column("pricing_unit", sa.Text(), nullable=False),
            sa.Column("requires_prescription", sa.Boolean(), nullable=False),
            sa.Column("home_visit_supported", sa.Boolean(), nullable=False),
            sa.Column("available", sa.Boolean(), nullable=False),
            sa.Column("rating", sa.Float(), nullable=False),
            sa.Column("review_count", sa.Integer(), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_healthcare_services")),
        )
        op.create_index(
            op.f("ix_healthcare_services_provider_id"), "healthcare_services", ["provider_id"], unique=False
        )

    if "payment_transactions" not in existing:
        op.create_table(
            "payment_transactions",
            sa.Column("booking_type", sa.Text(), nullable=False),
            sa.Column("booking_id", sa.String(length=64), nullable=False),
            sa.Column("patient_id", sa.String(length=64), nullable=False),
            sa.Column("amount", sa.Float(), nullable=False),
            sa.Column("currency", sa.Text(), nullable=False),
            sa.Column("method", sa.Text(), nullable=False),
            sa.Column("gateway_configured", sa.Boolean(), nullable=False),
            sa.Column("status", sa.Text(), nullable=False),
            sa.Column("invoice_number", sa.Text(), nullable=True),
            sa.Column("refund_reason", sa.Text(), nullable=True),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_payment_transactions")),
        )
        op.create_index(
            op.f("ix_payment_transactions_booking_id"), "payment_transactions", ["booking_id"], unique=False
        )
        op.create_index(
            op.f("ix_payment_transactions_patient_id"), "payment_transactions", ["patient_id"], unique=False
        )

    if "provider_reviews" not in existing:
        op.create_table(
            "provider_reviews",
            sa.Column("entity_type", sa.Text(), nullable=False),
            sa.Column("entity_id", sa.String(length=64), nullable=False),
            sa.Column("patient_id", sa.String(length=64), nullable=False),
            sa.Column("patient_name", sa.Text(), nullable=False),
            sa.Column("rating", sa.Integer(), nullable=False),
            sa.Column("comment", sa.Text(), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_provider_reviews")),
        )
        op.create_index(
            op.f("ix_provider_reviews_entity_id"), "provider_reviews", ["entity_id"], unique=False
        )
        op.create_index(
            op.f("ix_provider_reviews_patient_id"), "provider_reviews", ["patient_id"], unique=False
        )

    if "service_bookings" not in existing:
        op.create_table(
            "service_bookings",
            sa.Column("booking_code", sa.Text(), nullable=False),
            sa.Column("service_id", sa.String(length=64), nullable=False),
            sa.Column("provider_id", sa.String(length=64), nullable=False),
            sa.Column("patient_id", sa.String(length=64), nullable=False),
            sa.Column("patient_name", sa.Text(), nullable=False),
            sa.Column("family_member_id", sa.String(length=64), nullable=True),
            sa.Column("category", sa.Text(), nullable=False),
            sa.Column("scheduled_date", sa.Text(), nullable=False),
            sa.Column("scheduled_time", sa.Text(), nullable=False),
            sa.Column("duration_label", sa.Text(), nullable=True),
            sa.Column("service_address", sa.Text(), nullable=False),
            sa.Column("prescription_reference", sa.Text(), nullable=True),
            sa.Column("clinical_notes", sa.Text(), nullable=True),
            sa.Column("amount", sa.Float(), nullable=False),
            sa.Column("payment_status", sa.Text(), nullable=False),
            sa.Column("status", sa.Text(), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_service_bookings")),
        )
        op.create_index(
            op.f("ix_service_bookings_family_member_id"),
            "service_bookings",
            ["family_member_id"],
            unique=False,
        )
        op.create_index(
            op.f("ix_service_bookings_patient_id"), "service_bookings", ["patient_id"], unique=False
        )
        op.create_index(
            op.f("ix_service_bookings_provider_id"), "service_bookings", ["provider_id"], unique=False
        )
        op.create_index(
            op.f("ix_service_bookings_service_id"), "service_bookings", ["service_id"], unique=False
        )

    if "service_providers" not in existing:
        op.create_table(
            "service_providers",
            sa.Column("user_id", sa.String(length=64), nullable=True),
            sa.Column("provider_type", sa.Text(), nullable=False),
            sa.Column("display_name", sa.Text(), nullable=False),
            sa.Column("organization_name", sa.Text(), nullable=False),
            sa.Column("qualifications", sa.Text(), nullable=False),
            sa.Column("license_number", sa.Text(), nullable=False),
            sa.Column("verification_status", sa.Text(), nullable=False),
            sa.Column("phone", sa.Text(), nullable=False),
            sa.Column("city", sa.Text(), nullable=False),
            sa.Column("area", sa.Text(), nullable=False),
            sa.Column("address", sa.Text(), nullable=False),
            sa.Column("latitude", sa.Float(), nullable=False),
            sa.Column("longitude", sa.Float(), nullable=False),
            sa.Column("operating_hours", sa.Text(), nullable=False),
            sa.Column("available", sa.Boolean(), nullable=False),
            sa.Column("rating", sa.Float(), nullable=False),
            sa.Column("review_count", sa.Integer(), nullable=False),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_service_providers")),
        )
        op.create_index(op.f("ix_service_providers_user_id"), "service_providers", ["user_id"], unique=False)

    if "user_complaints" not in existing:
        op.create_table(
            "user_complaints",
            sa.Column("user_id", sa.String(length=64), nullable=True),
            sa.Column("target_type", sa.Text(), nullable=False),
            sa.Column("target_id", sa.String(length=64), nullable=False),
            sa.Column("subject", sa.Text(), nullable=False),
            sa.Column("description", sa.Text(), nullable=False),
            sa.Column("status", sa.Text(), nullable=False),
            sa.Column("resolution_notes", sa.Text(), nullable=True),
            sa.Column("resolved_by_user_id", sa.String(length=64), nullable=True),
            sa.Column("id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.PrimaryKeyConstraint("id", name=op.f("pk_user_complaints")),
        )
        op.create_index(
            op.f("ix_user_complaints_resolved_by_user_id"),
            "user_complaints",
            ["resolved_by_user_id"],
            unique=False,
        )
        op.create_index(op.f("ix_user_complaints_target_id"), "user_complaints", ["target_id"], unique=False)
        op.create_index(op.f("ix_user_complaints_user_id"), "user_complaints", ["user_id"], unique=False)


def downgrade():
    # The legacy ORM ignores additive tables and columns. Never drop them,
    # including on installations where they predate this revision.
    if (
        op.get_bind()
        .execute(
            sa.text(
                "SELECT 1 FROM users WHERE role NOT IN ('PATIENT','DOCTOR','HOSPITAL_ADMIN','AMBULANCE_STAFF') "
                "OR linked_provider_id IS NOT NULL OR linked_blood_bank_id IS NOT NULL "
                "OR linked_caretaker_id IS NOT NULL LIMIT 1"
            )
        )
        .first()
    ):
        raise RuntimeError("Cannot revert with ecosystem accounts or assignments")
