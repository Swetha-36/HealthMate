"""Recover only the dedicated, already seeded HealthMate demo."""
import getpass
import os
from dotenv import dotenv_values
from sqlalchemy import make_url
from pathlib import Path
import secrets
import sys

from sqlalchemy import URL, create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from app.core.security import verify_password
from scripts.demo_policies import policy_plan, apply_demo_policies
from scripts.setup_supabase import CLOUD, private_file, runtime_checks

HOST = "aws-0-eu-west-1.pooler.supabase.com"
REF = "zlgvdnwbdetrlpdnpfbx"
CREDS = Path.home() / ".healthmate-cloud-credentials.tsv"


PENDING = CLOUD.with_suffix(".env.pending")


def connect(url):
    return create_engine(url, hide_parameters=True, connect_args={"prepare_threshold": None})


def validate_demo(conn, credentials):
    if conn.exec_driver_sql("SELECT version_num FROM public.alembic_version").scalars().all() != ["0002_patient_family_auth_concurrency"]:
        sys.exit("Unexpected migration. Stopped.")
    if not conn.scalar(text("""SELECT rolcanlogin AND NOT (rolsuper OR rolcreaterole OR rolcreatedb
        OR rolbypassrls OR rolreplication) AND NOT EXISTS
        (SELECT FROM pg_auth_members WHERE member = r.oid)
        FROM pg_roles r WHERE rolname='hm_runtime'""")):
        sys.exit("Missing or unexpected runtime role. Stopped.")
    for table, total in (("users",21), ("doctors",10), ("patients",6), ("hospitals",5)):
        actual = conn.exec_driver_sql(f"SELECT count(*) FROM public.{table}").scalar_one()
        print(table, actual, "expected", total)
        if actual != total:
            sys.exit("Seed mismatch. Stopped.")
    accounts = {email: (role, hashed) for email, role, hashed in conn.exec_driver_sql(
        "SELECT email, role, password_hash FROM public.users")}
    lines = credentials.read_text().splitlines()
    if len(lines) != 21:
        sys.exit("Incomplete credential file.")
    for line in lines:
        role, email, password = line.split("\t")
        account = accounts.pop(email, None)
        if not account or account[0] != role or not verify_password(password, account[1]):
            sys.exit("Account mismatch. Stopped.")


def public_create(conn):
    return conn.scalar(text("""SELECT EXISTS(
        SELECT FROM pg_namespace n, aclexplode(n.nspacl) a
        WHERE n.nspname='public' AND a.grantee=0 AND a.privilege_type='CREATE')"""))


def named_permissions(conn):
    # Inspect grants by name without assuming the admin can impersonate this role.
    row = conn.exec_driver_sql("""
        SELECT has_schema_privilege('hm_runtime','public','USAGE'),
               has_table_privilege('hm_runtime','public.doctors','SELECT'),
               has_schema_privilege('hm_runtime','public','CREATE'),
               has_table_privilege('hm_runtime','public.audit_logs','DELETE,UPDATE,TRUNCATE'),
               has_table_privilege('hm_runtime','public.revoked_tokens','DELETE,UPDATE,TRUNCATE')
    """).one()
    for label, value in zip(("Schema access", "Doctor read access", "Schema CREATE",
                             "Audit modification", "Revocation modification"), row):
        print(label, value)
    return tuple(row)


def inspect_demo(conn, credentials):
    conn.exec_driver_sql("SET TRANSACTION READ ONLY")
    print("Checking demo records and credentials")
    validate_demo(conn, credentials)
    print("Checking public schema grants")
    shared = public_create(conn)
    print("PUBLIC has CREATE", shared)
    print("Checking hm_runtime grants")
    rights = named_permissions(conn)
    if rights[:2] != (True, True):
        sys.exit("Required read permissions missing. No changes.")
    return shared, rights


def repair(conn, shared, password):
    conn.exec_driver_sql("SET LOCAL lock_timeout='5s'")
    if shared:
        conn.exec_driver_sql("REVOKE CREATE ON SCHEMA public FROM PUBLIC")
    conn.exec_driver_sql("REVOKE CREATE ON SCHEMA public FROM hm_runtime")
    for table in ("audit_logs", "revoked_tokens"):
        conn.exec_driver_sql(f"REVOKE UPDATE, DELETE, TRUNCATE ON public.{table} FROM hm_runtime")
    if named_permissions(conn) != (True, True, False, False, False):
        sys.exit("Runtime grants failed validation. Rolling back. Keep the API stopped.")
    print("Rotating the runtime account password")
    conn.exec_driver_sql(f"ALTER ROLE hm_runtime PASSWORD '{password}'")


def main():
    if not sys.stdin.isatty() or CLOUD.exists() or not CREDS.is_file() or CREDS.stat().st_mode & 0o077:
        sys.exit("Need a terminal, private demo credentials and no existing cloud configuration.")
    if PENDING.exists() and sys.argv[1:] != ["--check-only"]:
        print("Verifying previously saved runtime settings. No password rotation.")
        return verify_pending()
    print("Dedicated demo", REF, HOST)
    ca = Path(input("CA certificate path: ").strip()).expanduser().resolve(strict=True)
    admin = URL.create("postgresql+psycopg", username="postgres."+REF, host=HOST,
        port=5432, database="postgres", password=getpass.getpass("Database password (hidden): "),
        query={"sslmode":"verify-full", "sslrootcert":str(ca), "connect_timeout":"15"})
    engine = connect(admin)
    with engine.connect() as conn:
        shared, rights = inspect_demo(conn, CREDS)
        plan = policy_plan(conn)
        if plan:
            print("Default deny confirmed. Affected tables:", ", ".join(plan))
    if sys.argv[1:] == ["--check-only"]:
        print("Read-only check complete. No changes.")
        return
    fix_rows = sys.argv[1:] == ["--repair-rls"]
    if plan and not fix_rows:
        sys.exit("Default deny detected. Use --repair-rls for dedicated synthetic data only.")
    if fix_rows:
        if not plan or shared or rights != (True, True, False, False, False):
            sys.exit("Unexpected RLS or grants. No changes.")
        print("RLS stays enabled. Only FastAPI's hm_runtime login will get policies across demo rows.")
        print("No data will be inserted or removed. Only the runtime password will rotate.")
    elif shared:
        print("PUBLIC grants CREATE on the public schema. Removing this grant affects all roles relying on it in this database.")
    print("This will restrict hm_runtime privileges and rotate only its database password.")
    if input("Only for this dedicated demo. Type REPAIR DEMO to proceed or press Enter to cancel: ") != "REPAIR DEMO":
        sys.exit("Cancelled without changes.")
    password = secrets.token_hex(32)
    runtime = admin.set(username="hm_runtime."+REF, password=password)
    private_file(PENDING, "\n".join(["DATABASE_URL="+runtime.render_as_string(hide_password=False),
        "ENVIRONMENT=development","JWT_EXPIRE_MINUTES=30","JWT_SECRET_KEY="+secrets.token_hex(48),
        "ENCRYPTION_KEY="+secrets.token_hex(32),"HEALTHMATE_DEV_SEED_PASSWORD="+secrets.token_hex(24),
        "UPLOAD_DIR=uploads/cloud-demo",""]))
    committed = False
    try:
        with engine.begin() as conn:
            if public_create(conn) != shared or named_permissions(conn) != rights:
                sys.exit("Privileges changed during inspection. Stopped.")
            if fix_rows:
                conn.exec_driver_sql("SET LOCAL lock_timeout='5s'")
                apply_demo_policies(conn, plan)
                print("Rotating only the runtime password")
                conn.exec_driver_sql(f"ALTER ROLE hm_runtime PASSWORD '{password}'")
            else:
                repair(conn, shared, password)
        committed = True
    finally:
        if not committed:
            PENDING.unlink(missing_ok=True)
    engine.dispose()
    verify_pending()


def verify_pending():
    if CLOUD.exists() or not PENDING.is_file() or PENDING.is_symlink() or PENDING.stat().st_mode & 0o077:
        sys.exit("Private pending configuration required. Keep API stopped.")
    runtime = make_url(dotenv_values(PENDING, interpolate=False)["DATABASE_URL"])
    if (runtime.host, runtime.username, runtime.port, runtime.database, runtime.query.get("sslmode")) != (
            HOST, "hm_runtime."+REF, 5432, "postgres", "verify-full"):
        sys.exit("Unexpected pending connection settings.")
    print("Verifying the restricted login directly")
    with connect(runtime).connect() as conn:
        for name, expected in (("users", 21), ("patients", 6), ("hospitals", 5),
                               ("doctor_availability", 10), ("doctor_hospital_assignments", 10),
                               ("hospital_beds", 15)):
            count = conn.exec_driver_sql(f"SELECT count(*) FROM public.{name}").scalar_one()
            print("Runtime", name, count, "expected", expected)
            if count != expected:
                sys.exit("Unexpected visibility after commit. Keep API stopped.")
        if conn.scalar(text("SELECT current_user")) != "hm_runtime" or not runtime_checks(conn):
            sys.exit("New runtime login failed validation. Keep API stopped.")
    os.link(PENDING, CLOUD)
    PENDING.unlink()
    print("Recovery complete. Runtime login verified and cloud configuration saved.")


if __name__ == "__main__":
    if sys.argv[1:] not in ([], ["--check-only"], ["--repair-rls"]):
        sys.exit("Use --check-only for inspection or no arguments for interactive recovery.")
    try:
        main()
    except SQLAlchemyError as exc:
        sys.exit(f"Database check failed ({type(exc).__name__}, SQLSTATE {getattr(getattr(exc,'orig',None),'sqlstate',None)}). Keep API stopped.")
