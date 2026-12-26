"""Read-only check of the HealthMate schema against ORM metadata."""
import getpass
from pathlib import Path
import psycopg
from sqlalchemy import create_engine, URL
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from app.db.base import Base
import app.models.domain

def main():
    host = input("Session pooler host: ").strip()
    user = input("Session pooler user: ").strip()
    ca = str(Path(input("CA certificate path: ").strip()).expanduser().resolve(strict=True))
    password = getpass.getpass("Database password (hidden): ")
    url = URL.create("postgresql+psycopg", username=user, password=password, host=host,
                     port=5432, database="postgres",
                     query={"sslmode":"verify-full", "sslrootcert":ca, "connect_timeout":"10"})
    engine = create_engine(url, hide_parameters=True, connect_args={"prepare_threshold":None})
    try:
        with engine.connect() as conn:
            conn.exec_driver_sql("SET TRANSACTION READ ONLY")
            def include(obj, name, kind, reflected, compare_to):
                return kind != "table" or name in Base.metadata.tables
            ctx = MigrationContext.configure(conn, opts={"compare_type":True, "include_object":include})
            diffs = compare_metadata(ctx, Base.metadata)
            revision = conn.exec_driver_sql("SELECT version_num FROM public.alembic_version").scalars().all()
            print("Migration:", revision)
            if diffs:
                print("Schema differences found. Review before seeding.")
                for diff in diffs:
                    print(str(diff)[:300])
            else:
                print("No ORM schema differences detected.")
    except Exception as exc:
        print("Check failed:", type(exc).__name__)
    finally:
        engine.dispose()

if __name__ == "__main__":
    main()
