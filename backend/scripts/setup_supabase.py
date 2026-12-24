"""Provision an empty, dedicated demo project. Run from backend/."""
import getpass
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys

from dotenv import dotenv_values, load_dotenv
from sqlalchemy import URL, create_engine, make_url, text
from sqlalchemy.exc import SQLAlchemyError

from app.db.base import Base
import app.models.domain  # register tables

CLOUD = Path.home() / ".healthmate-cloud.env"


def private_file(path, content):
    with os.fdopen(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as out:
        out.write(content)


def runtime_checks(conn):
    row = conn.exec_driver_sql("""
        SELECT (SELECT count(*) FROM public.doctors),
               has_table_privilege(current_user, 'public.audit_logs','DELETE'),
               has_schema_privilege(current_user,'public','CREATE')
    """).one()
    print("Runtime doctor count", row[0], "expected 10")
    print("Can delete audit logs", row[1], "expected False")
    print("Can create public objects", row[2], "expected False")
    return tuple(row) == (10, False, False)


def setup(local, reuse=False):
    env = Path(".env")
    if local:
        url = make_url(dotenv_values(env)["DATABASE_URL"])
        if (url.host, url.port, url.database, url.username) != ("127.0.0.1", 55489, "healthmate_ceo", "postgres"):
            sys.exit("Local administrator URL for the isolated demo required.")
    else:
        if not sys.stdin.isatty() or CLOUD.exists() or (Path.home()/".healthmate-cloud-credentials.tsv").exists():
            sys.exit("Use an interactive terminal with no existing cloud demo files.")
        host = input("Connect > Session pooler host only (port 5432): ").strip()
        user = input("Session pooler user (postgres.projectref): ").strip()
        if not re.fullmatch(r"[a-z0-9-]+\.pooler\.supabase\.com", host) or not re.fullmatch(r"postgres\.[a-z0-9]{20}", user):
            sys.exit("Invalid Supabase session pooler settings.")
        ca = Path(input("Downloaded Supabase CA certificate path: ").strip()).expanduser().resolve(strict=True)
        if input(f"Confirm empty synthetic-only project {user}, Data API disabled, SSL enforced, PostGIS enabled. Type SETUP DEMO: ") != "SETUP DEMO":
            sys.exit("Cancelled")
        url = URL.create("postgresql+psycopg", username=user, password=getpass.getpass("Database password (hidden): "),
                         host=host, port=5432, database="postgres",
                         query={"sslmode":"verify-full","sslrootcert":str(ca),"connect_timeout":"10"})
    engine = create_engine(url, connect_args={"prepare_threshold":None}, hide_parameters=True)
    with engine.connect() as conn:
        if not conn.scalar(text("SELECT EXISTS(SELECT FROM pg_extension WHERE extname='postgis')")):
            sys.exit("Enable PostGIS first.")
        if conn.scalar(text("SELECT EXISTS(SELECT FROM pg_roles WHERE rolname='hm_runtime')")):
            sys.exit("Runtime role already exists, stopping.")
        if reuse:
            from alembic.autogenerate import compare_metadata
            from alembic.migration import MigrationContext
            from sqlalchemy import inspect
            conn.exec_driver_sql("SET TRANSACTION READ ONLY")
            tables = set(inspect(conn).get_table_names(schema="public"))
            expected = set(Base.metadata.tables) | {"alembic_version"}
            if tables - {"spatial_ref_sys"} != expected:
                sys.exit("Unexpected or missing public tables. Stopping.")
            if conn.exec_driver_sql("SELECT version_num FROM public.alembic_version").scalars().all() != ["0002_patient_family_auth_concurrency"]:
                sys.exit("Unexpected migration revision. Stopping.")
            ctx = MigrationContext.configure(conn, opts={"compare_type": True,
                "include_object": lambda obj, name, kind, reflected, compare_to:
                    kind != "table" or name in Base.metadata.tables})
            if compare_metadata(ctx, Base.metadata):
                sys.exit("Schema differences detected. Stopping.")
            quote = conn.dialect.identifier_preparer.quote
            for table in Base.metadata.tables:
                if conn.exec_driver_sql(f"SELECT EXISTS(SELECT 1 FROM public.{quote(table)} LIMIT 1)").scalar():
                    sys.exit("Existing records found. Stopping.")
        elif not local and conn.scalar(text("""SELECT EXISTS(SELECT FROM pg_tables WHERE schemaname='public'
                                      AND tablename <> 'spatial_ref_sys')""")):
            sys.exit("Project contains public tables. Stopping without changes.")
    if not local:
        admin = dict(os.environ, DATABASE_URL=url.render_as_string(hide_password=False),
                     ENVIRONMENT="development", CEO_DEMO_HOST=host)
        if not reuse:
            subprocess.run([sys.executable,"-m","alembic","upgrade","head"], env=admin, check=True)
        with engine.begin() as conn:
            for table in Base.metadata.tables:
                conn.exec_driver_sql(f"REVOKE ALL ON public.{table} FROM anon, authenticated, PUBLIC")
        subprocess.run([sys.executable,"-m","scripts.seed_ceo"], env=admin, check=True)
    password = secrets.token_hex(32)
    with engine.begin() as conn:
        # Only generated hex characters and internal schema identifiers enter DDL.
        conn.exec_driver_sql(f"CREATE ROLE hm_runtime LOGIN PASSWORD '{password}'")
        conn.exec_driver_sql("GRANT USAGE ON SCHEMA public TO hm_runtime")
        if conn.scalar(text("SELECT to_regnamespace('extensions') IS NOT NULL")):
            conn.exec_driver_sql("GRANT USAGE ON SCHEMA extensions TO hm_runtime")
        for table in Base.metadata.tables:
            rights = "SELECT, INSERT, UPDATE, DELETE"
            if table in {"audit_logs","revoked_tokens"}:
                rights = "SELECT, INSERT"
            elif table in {"users","patients","appointments","password_reset_tokens"}:
                rights = "SELECT, INSERT, UPDATE"
            conn.exec_driver_sql(f"GRANT {rights} ON public.{table} TO hm_runtime")
    runtime = url.set(username=url.username.replace("postgres","hm_runtime",1),password=password)
    with create_engine(runtime, connect_args={"prepare_threshold":None}).connect() as conn:
        if not runtime_checks(conn):
            sys.exit("Keep API stopped. For the seeded cloud demo run python -m scripts.recover_supabase.")
    line = "DATABASE_URL="+runtime.render_as_string(hide_password=False)
    if local:
        private_file(Path.home()/".healthmate-local-admin.env",env.read_text())
        temp = Path(".env.runtime.tmp")
        private_file(temp,re.sub(r"(?m)^DATABASE_URL=.*$",lambda _:line,env.read_text()))
        temp.replace(env)
    else:
        private_file(CLOUD, "\n".join([line, "ENVIRONMENT=development","JWT_EXPIRE_MINUTES=30",
            "JWT_SECRET_KEY="+secrets.token_hex(48),"ENCRYPTION_KEY="+secrets.token_hex(32),
            "HEALTHMATE_DEV_SEED_PASSWORD="+secrets.token_hex(24),"UPLOAD_DIR=uploads/cloud-demo",""]))
    print("Restricted demo database connected. Restart the API.")


if __name__ == "__main__":
    if sys.argv[1:] == ["--serve"]:
        if not CLOUD.is_file() or CLOUD.stat().st_mode & 0o077:
            sys.exit("Private cloud configuration required.")
        load_dotenv(CLOUD, override=True, interpolate=False)
        os.execl(sys.executable,sys.executable,"-m","uvicorn","app.main:app","--host","127.0.0.1","--port","8020","--no-access-log")
    if sys.argv[1:] not in ([],["--local"],["--reuse-schema"]):
        sys.exit("Use --reuse-schema for an existing empty HealthMate schema, --local for local provisioning, or --serve for the cloud API.")
    try:
        setup(sys.argv[1:] == ["--local"], reuse=sys.argv[1:] == ["--reuse-schema"])
    except SQLAlchemyError as exc:
        sys.exit(f"{type(exc).__name__}. Check host, CA, password and permissions. Inspect project before retrying.")
