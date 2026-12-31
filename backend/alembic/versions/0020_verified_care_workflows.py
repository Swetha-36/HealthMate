"""Additive Pass 5 schema: facility assignments, idempotency, events, outbox, report versions, inventory ledger, and fulfillment lines."""

from alembic import op
import sqlalchemy as sa

revision = "0020_verified_care_workflows"
down_revision = "0019_privacy"
branch_labels = None
depends_on = None


def _add_column_if_missing(table: str, col: sa.Column, existing_cols: set[str]) -> None:
    if col.name not in existing_cols:
        op.add_column(table, col)


def upgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    if "care_facility_assignments" not in tables:
        op.create_table(
            "care_facility_assignments",
            sa.Column("id", sa.String(length=64), primary_key=True),
            sa.Column("user_id", sa.String(length=64), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("facility_type", sa.String(length=24), nullable=False),
            sa.Column("facility_id", sa.String(length=64), nullable=False),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("capabilities_json", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("verification_evidence_ref", sa.String(length=191), nullable=False),
            sa.Column("credential_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("valid_from", sa.DateTime(timezone=True), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("revoked_reason", sa.String(length=255), nullable=True),
            sa.Column("granted_by_user_id", sa.String(length=64), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.CheckConstraint("facility_type IN ('LAB', 'PHARMACY')", name="ck_cfa_facility_type"),
            sa.UniqueConstraint("user_id", "facility_type", "facility_id", name="uq_cfa_user_facility"),
        )
        op.create_index("ix_care_facility_assignments_user_id", "care_facility_assignments", ["user_id"])
        op.create_index("ix_care_facility_assignments_facility_id", "care_facility_assignments", ["facility_id"])
        op.create_index("ix_care_facility_assignments_tenant_id", "care_facility_assignments", ["tenant_id"])

    if "workflow_idempotency_keys" not in tables:
        op.create_table(
            "workflow_idempotency_keys",
            sa.Column("id", sa.String(length=64), primary_key=True),
            sa.Column("actor_id", sa.String(length=64), nullable=False),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("command", sa.String(length=80), nullable=False),
            sa.Column("resource_id", sa.String(length=64), nullable=False),
            sa.Column("idempotency_key", sa.String(length=64), nullable=False),
            sa.Column("payload_digest", sa.String(length=64), nullable=False),
            sa.Column("status_code", sa.Integer(), nullable=False, server_default="200"),
            sa.Column("response_json", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint(
                "actor_id",
                "tenant_id",
                "command",
                "resource_id",
                "idempotency_key",
                name="uq_wf_idempotency_scope",
            ),
        )
        op.create_index("ix_workflow_idempotency_keys_actor_id", "workflow_idempotency_keys", ["actor_id"])

    if "workflow_events" not in tables:
        op.create_table(
            "workflow_events",
            sa.Column("id", sa.String(length=64), primary_key=True),
            sa.Column("event_id", sa.String(length=64), nullable=False, unique=True),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("aggregate_type", sa.String(length=48), nullable=False),
            sa.Column("aggregate_id", sa.String(length=64), nullable=False),
            sa.Column("sequence", sa.Integer(), nullable=False),
            sa.Column("action", sa.String(length=64), nullable=False),
            sa.Column("previous_state", sa.String(length=48), nullable=True),
            sa.Column("next_state", sa.String(length=48), nullable=False),
            sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("actor_user_id", sa.String(length=64), nullable=False),
            sa.Column("actor_role", sa.String(length=40), nullable=False),
            sa.Column("organization_id", sa.String(length=64), nullable=True),
            sa.Column("correlation_id", sa.String(length=64), nullable=False),
            sa.Column("evidence_ref", sa.String(length=191), nullable=True),
            sa.Column("summary_json", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("aggregate_type", "aggregate_id", "sequence", name="uq_wf_event_agg_seq"),
        )
        op.create_index("ix_workflow_events_aggregate_id", "workflow_events", ["aggregate_id"])
        op.create_index("ix_workflow_events_correlation_id", "workflow_events", ["correlation_id"])

    if "workflow_outbox" not in tables:
        op.create_table(
            "workflow_outbox",
            sa.Column("id", sa.String(length=64), primary_key=True),
            sa.Column("event_id", sa.String(length=64), nullable=False, unique=True),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("topic", sa.String(length=80), nullable=False),
            sa.Column("aggregate_id", sa.String(length=64), nullable=False),
            sa.Column("sequence", sa.Integer(), nullable=False),
            sa.Column("payload_ref", sa.String(length=191), nullable=False),
            sa.Column("correlation_id", sa.String(length=64), nullable=False),
            sa.Column("schema_version", sa.String(length=16), nullable=False, server_default="1"),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="PENDING"),
            sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("max_attempts", sa.Integer(), nullable=False, server_default="5"),
            sa.Column("next_attempt_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("last_error", sa.String(length=255), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
            sa.CheckConstraint(
                "status IN ('PENDING', 'PROCESSING', 'DONE', 'DEAD_LETTER')",
                name="ck_wf_outbox_status",
            ),
        )
        op.create_index("ix_workflow_outbox_status", "workflow_outbox", ["status"])
        op.create_index("ix_workflow_outbox_topic", "workflow_outbox", ["topic"])

    if "diagnostic_report_versions" not in tables:
        op.create_table(
            "diagnostic_report_versions",
            sa.Column("id", sa.String(length=64), primary_key=True),
            sa.Column("booking_id", sa.String(length=64), sa.ForeignKey("diagnostic_bookings.id", ondelete="CASCADE"), nullable=False),
            sa.Column("lab_id", sa.String(length=64), nullable=False),
            sa.Column("tenant_id", sa.String(length=64), nullable=False),
            sa.Column("document_id", sa.String(length=64), sa.ForeignKey("medical_documents.id", ondelete="RESTRICT"), nullable=False),
            sa.Column("version_number", sa.Integer(), nullable=False),
            sa.Column("supersedes_version_id", sa.String(length=64), nullable=True),
            sa.Column("correction_reason", sa.String(length=500), nullable=True),
            sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("specimen_ref", sa.String(length=120), nullable=False),
            sa.Column("accession_number", sa.String(length=120), nullable=False),
            sa.Column("checksum_sha256", sa.String(length=64), nullable=False),
            sa.Column("provenance_type", sa.String(length=40), nullable=False, server_default="VERIFIED_LAB_ARTIFACT"),
            sa.Column("structured_measurements_json", sa.Text(), nullable=True),
            sa.Column("clinical_signed", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("evidence_ref", sa.String(length=191), nullable=False),
            sa.Column("released_by_user_id", sa.String(length=64), nullable=False),
            sa.Column("released_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("booking_id", "version_number", name="uq_diag_report_ver"),
        )
        op.create_index("ix_diagnostic_report_versions_booking_id", "diagnostic_report_versions", ["booking_id"])

    if "pharmacy_inventory_ledger" not in tables:
        op.create_table(
            "pharmacy_inventory_ledger",
            sa.Column("id", sa.String(length=64), primary_key=True),
            sa.Column("pharmacy_id", sa.String(length=64), sa.ForeignKey("pharmacy_partners.id", ondelete="CASCADE"), nullable=False),
            sa.Column("medicine_key", sa.String(length=191), nullable=False),
            sa.Column("on_hand", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("reserved", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("pharmacy_id", "medicine_key", name="uq_rx_ledger_pharm_key"),
            sa.CheckConstraint(
                "on_hand >= 0 AND reserved >= 0 AND reserved <= on_hand",
                name="ck_rx_ledger_nonneg_bounds",
            ),
        )
        op.create_index("ix_pharmacy_inventory_ledger_pharmacy_id", "pharmacy_inventory_ledger", ["pharmacy_id"])

    if "pharmacy_fulfillment_lines" not in tables:
        op.create_table(
            "pharmacy_fulfillment_lines",
            sa.Column("id", sa.String(length=64), primary_key=True),
            sa.Column("order_id", sa.String(length=64), sa.ForeignKey("pharmacy_orders.id", ondelete="CASCADE"), nullable=False),
            sa.Column("order_item_id", sa.String(length=64), sa.ForeignKey("pharmacy_order_items.id", ondelete="CASCADE"), nullable=False, unique=True),
            sa.Column("medicine_id", sa.String(length=64), nullable=True),
            sa.Column("ordered_packs", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("units_per_pack", sa.Integer(), nullable=False, server_default="15"),
            sa.Column("verified_packs", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("packed_packs", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("dispatched_packs", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("delivered_packs", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("received_units", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("applied_to_balance", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("discrepancy_status", sa.String(length=32), nullable=False, server_default="NONE"),
            sa.Column("discrepancy_note", sa.String(length=500), nullable=True),
            sa.Column("delivery_event_id", sa.String(length=80), nullable=True),
            sa.Column("prescription_document_id", sa.String(length=64), nullable=True),
            sa.Column("prescription_version", sa.Integer(), nullable=True),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.CheckConstraint(
                "discrepancy_status IN ('NONE', 'SHORT_SUPPLY', 'PENDING_RECONCILIATION', 'RESOLVED')",
                name="ck_rx_line_discrepancy",
            ),
        )
        op.create_index("ix_pharmacy_fulfillment_lines_order_id", "pharmacy_fulfillment_lines", ["order_id"])

    if "medical_documents" in tables:
        md_cols = {c["name"] for c in insp.get_columns("medical_documents")}
        _add_column_if_missing("medical_documents", sa.Column("source_type", sa.String(length=40), nullable=False, server_default="PATIENT_UPLOAD"), md_cols)
        _add_column_if_missing("medical_documents", sa.Column("source_facility_id", sa.String(length=64), nullable=True), md_cols)
        _add_column_if_missing("medical_documents", sa.Column("version_number", sa.Integer(), nullable=False, server_default="1"), md_cols)
        _add_column_if_missing("medical_documents", sa.Column("supersedes_document_id", sa.String(length=64), nullable=True), md_cols)
        _add_column_if_missing("medical_documents", sa.Column("correction_reason", sa.String(length=500), nullable=True), md_cols)
        _add_column_if_missing("medical_documents", sa.Column("is_current", sa.Boolean(), nullable=False, server_default=sa.true()), md_cols)
        _add_column_if_missing("medical_documents", sa.Column("checksum_sha256", sa.String(length=64), nullable=True), md_cols)
        _add_column_if_missing("medical_documents", sa.Column("legacy_unverified", sa.Boolean(), nullable=False, server_default=sa.false()), md_cols)

    if "diagnostic_labs" in tables:
        dl_cols = {c["name"] for c in insp.get_columns("diagnostic_labs")}
        _add_column_if_missing("diagnostic_labs", sa.Column("tenant_id", sa.String(length=64), nullable=True), dl_cols)
        _add_column_if_missing("diagnostic_labs", sa.Column("verified_fulfillment", sa.Boolean(), nullable=False, server_default=sa.false()), dl_cols)

    if "diagnostic_bookings" in tables:
        db_cols = {c["name"] for c in insp.get_columns("diagnostic_bookings")}
        had_legacy_col = "legacy_unverified" in db_cols
        _add_column_if_missing("diagnostic_bookings", sa.Column("version", sa.Integer(), nullable=False, server_default="1"), db_cols)
        _add_column_if_missing("diagnostic_bookings", sa.Column("tenant_id", sa.String(length=64), nullable=True), db_cols)
        _add_column_if_missing("diagnostic_bookings", sa.Column("assigned_tech_user_id", sa.String(length=64), nullable=True), db_cols)
        _add_column_if_missing("diagnostic_bookings", sa.Column("specimen_ref", sa.String(length=120), nullable=True), db_cols)
        _add_column_if_missing("diagnostic_bookings", sa.Column("accession_number", sa.String(length=120), nullable=True), db_cols)
        _add_column_if_missing("diagnostic_bookings", sa.Column("rejection_reason", sa.String(length=500), nullable=True), db_cols)
        _add_column_if_missing("diagnostic_bookings", sa.Column("last_actor_user_id", sa.String(length=64), nullable=True), db_cols)
        _add_column_if_missing("diagnostic_bookings", sa.Column("last_correlation_id", sa.String(length=64), nullable=True), db_cols)
        _add_column_if_missing("diagnostic_bookings", sa.Column("source_verified", sa.Boolean(), nullable=False, server_default=sa.false()), db_cols)
        _add_column_if_missing("diagnostic_bookings", sa.Column("current_report_version", sa.Integer(), nullable=False, server_default="0"), db_cols)
        _add_column_if_missing("diagnostic_bookings", sa.Column("legacy_unverified", sa.Boolean(), nullable=False, server_default=sa.false()), db_cols)
        if not had_legacy_col:
            # Never silently treat pre-existing synced lab reports as verified.
            op.execute(sa.text("UPDATE diagnostic_bookings SET legacy_unverified = true WHERE report_synced = true"))
            if "medical_documents" in tables:
                op.execute(
                    sa.text(
                        "UPDATE medical_documents SET legacy_unverified = true, source_type = 'LEGACY_UNVERIFIED' "
                        "WHERE category = 'Lab Report' AND storage_key IS NULL"
                    )
                )
        existing_db_cks = insp.get_check_constraints("diagnostic_bookings")
        db_needs_ck = not any("sample_rejected" in str(c.get("sqltext") or "") for c in existing_db_cks)
        if db_needs_ck:
            with op.batch_alter_table("diagnostic_bookings") as batch:
                for ck in existing_db_cks:
                    nm = ck.get("name") or ""
                    if "diag_booking_valid_status" in nm:
                        batch.drop_constraint(nm.removeprefix("ck_diagnostic_bookings_"), type_="check")
                        break
                batch.create_check_constraint(
                    "diag_booking_valid_status",
                    "status IN ('booked', 'technician_assigned', 'sample_collected', 'sample_rejected', 'processing', 'report_ready', 'rejected', 'cancelled')",
                )

    if "pharmacy_partners" in tables:
        pp_cols = {c["name"] for c in insp.get_columns("pharmacy_partners")}
        _add_column_if_missing("pharmacy_partners", sa.Column("tenant_id", sa.String(length=64), nullable=True), pp_cols)
        _add_column_if_missing("pharmacy_partners", sa.Column("verified_fulfillment", sa.Boolean(), nullable=False, server_default=sa.false()), pp_cols)

    if "pharmacy_orders" in tables:
        po_cols = {c["name"] for c in insp.get_columns("pharmacy_orders")}
        had_legacy_col = "legacy_unverified" in po_cols
        _add_column_if_missing("pharmacy_orders", sa.Column("version", sa.Integer(), nullable=False, server_default="1"), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("tenant_id", sa.String(length=64), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("rejection_reason", sa.String(length=500), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("verified_by_user_id", sa.String(length=64), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("packed_by_user_id", sa.String(length=64), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("packed_at", sa.DateTime(timezone=True), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("pack_evidence_ref", sa.String(length=191), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("dispatched_by_user_id", sa.String(length=64), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("dispatched_at", sa.DateTime(timezone=True), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("dispatch_evidence_ref", sa.String(length=191), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("delivery_evidence_ref", sa.String(length=191), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("delivery_adapter", sa.String(length=64), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("delivery_verified_at", sa.DateTime(timezone=True), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("prescription_version", sa.Integer(), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("invoice_evidence_ref", sa.String(length=191), nullable=True), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("has_reconciliation_issue", sa.Boolean(), nullable=False, server_default=sa.false()), po_cols)
        _add_column_if_missing("pharmacy_orders", sa.Column("legacy_unverified", sa.Boolean(), nullable=False, server_default=sa.false()), po_cols)
        if not had_legacy_col:
            op.execute(sa.text("UPDATE pharmacy_orders SET legacy_unverified = true WHERE stock_restocked = true"))
            if "medical_documents" in tables:
                op.execute(
                    sa.text(
                        "UPDATE medical_documents SET legacy_unverified = true, source_type = 'LEGACY_UNVERIFIED' "
                        "WHERE category = 'Billing & Invoice' AND storage_key IS NULL"
                    )
                )
        existing_po_cks = insp.get_check_constraints("pharmacy_orders")
        po_needs_ck = not any("'rejected'" in str(c.get("sqltext") or "") for c in existing_po_cks)
        if po_needs_ck:
            with op.batch_alter_table("pharmacy_orders") as batch:
                for ck in existing_po_cks:
                    nm = ck.get("name") or ""
                    if "pharmacy_order_valid_status" in nm:
                        batch.drop_constraint(nm.removeprefix("ck_pharmacy_orders_"), type_="check")
                        break
                batch.create_check_constraint(
                    "pharmacy_order_valid_status",
                    "status IN ('placed', 'pharmacist_verified', 'packed', 'out_for_delivery', 'delivered', 'rejected', 'cancelled')",
                )


def downgrade() -> None:
    # Preserve clinical/evidence history and security restrictions on rollback.
    pass
