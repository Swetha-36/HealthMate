"""Generate an idempotent PostgreSQL + PostGIS schema SQL script for Supabase SQL Editor."""
from pathlib import Path

from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex, CreateTable

from app.db.base import Base
import app.models.domain  # noqa: F401


def generate_supabase_sql() -> str:
    dialect = postgresql.dialect()
    lines = [
        "-- =============================================================================",
        "-- HealthMate / MediConnect — Complete Supabase PostgreSQL + PostGIS Schema",
        "-- Generated directly from backend/app/models/domain.py (26 tables).",
        "-- Safe to paste directly into Supabase Dashboard -> SQL Editor and run.",
        "-- =============================================================================",
        "",
        "DO $$ BEGIN",
        "  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN",
        "    CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;",
        "  ELSE",
        "    CREATE EXTENSION IF NOT EXISTS postgis;",
        "  END IF;",
        "END $$;",
        "",
        "SET search_path TO public, extensions;",
        "",
    ]

    for table in Base.metadata.sorted_tables:
        ddl = str(CreateTable(table, if_not_exists=True).compile(dialect=dialect)).rstrip()
        lines.append(f"{ddl};")
        for idx in sorted(table.indexes, key=lambda i: i.name or ""):
            idx_ddl = str(CreateIndex(idx, if_not_exists=True).compile(dialect=dialect)).rstrip()
            lines.append(f"{idx_ddl};")
        lines.append("")

    # Stamp Alembic version table so subsequent `alembic upgrade head` sees head applied
    lines.extend(
        [
            "CREATE TABLE IF NOT EXISTS alembic_version (",
            "    version_num VARCHAR(64) NOT NULL,",
            "    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)",
            ");",
            "INSERT INTO alembic_version (version_num)",
            "SELECT '0002_patient_family_auth_concurrency'",
            "WHERE NOT EXISTS (SELECT 1 FROM alembic_version);",
            "",
        ]
    )
    return "\n".join(lines)


if __name__ == "__main__":
    out_path = Path(__file__).resolve().parents[1] / "supabase" / "schema.sql"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sql = generate_supabase_sql()
    out_path.write_text(sql, encoding="utf-8")
    print(f"Wrote {len(Base.metadata.sorted_tables)} tables to {out_path}")
