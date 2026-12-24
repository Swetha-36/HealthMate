"""Policies exclusively for the dedicated synthetic HealthMate database."""
from app.db.base import Base
import app.models.domain  # register models


def policy_plan(conn):
    rows = conn.exec_driver_sql("""
        SELECT c.relname, c.relrowsecurity,
               EXISTS (SELECT FROM pg_policy p WHERE p.polrelid=c.oid),
               pg_get_userbyid(c.relowner) = current_user
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind IN ('r','p')
    """)
    tables = {name: (enabled, policies, owned) for name, enabled, policies, owned in rows
              if name in Base.metadata.tables}
    if set(tables) != set(Base.metadata.tables):
        raise SystemExit("Missing HealthMate tables. Stopped.")
    enabled = tuple(sorted(t for t, flags in tables.items() if flags[0]))
    existing = tuple(sorted(t for t, flags in tables.items() if flags[1]))
    print("Doctors RLS enabled", tables["doctors"][0])
    print("Existing policies on", ", ".join(existing) or "no app tables")
    print("RLS enabled on", len(enabled), "app tables")
    if not enabled:
        return ()
    if existing:
        raise SystemExit("Existing policies need review. No policy changes attempted.")
    if "doctors" not in enabled or any(not tables[t][2] for t in enabled):
        raise SystemExit("Unexpected doctors RLS or table owner. Stopped.")
    return enabled


def apply_demo_policies(conn, plan):
    if not plan:
        raise SystemExit("Doctors RLS is off. Cannot attribute missing rows to default deny.")
    if not set(plan) <= set(Base.metadata.tables):
        raise SystemExit("Unrecognized table.")
    quote = conn.dialect.identifier_preparer.quote
    for name in sorted(plan):
        conn.exec_driver_sql(f"LOCK TABLE public.{quote(name)} IN SHARE ROW EXCLUSIVE MODE")
    if policy_plan(conn) != plan:
        raise SystemExit("Policy configuration changed. Stopped.")
    # Only this server login can act across demo patients. FastAPI authorizes end users.
    predicate = "(current_user = 'hm_runtime')"
    for name in plan:
        table = "public." + quote(name)
        clauses = {"SELECT": f"USING {predicate}", "INSERT": f"WITH CHECK {predicate}"}
        if name not in {"audit_logs", "revoked_tokens"}:
            clauses["UPDATE"] = f"USING {predicate} WITH CHECK {predicate}"
        if name in {"hospital_photos", "hospital_equipment", "hospital_facilities",
                    "family_access_permissions"}:
            clauses["DELETE"] = f"USING {predicate}"
        for operation, clause in clauses.items():
            conn.exec_driver_sql(
                f"CREATE POLICY hm_demo_{operation.lower()} ON {table} "
                f"FOR {operation} TO hm_runtime {clause}"
            )
