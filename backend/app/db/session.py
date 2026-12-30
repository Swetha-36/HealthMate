"""Database engine and SQLAlchemy Session dependency."""
from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


def build_engine(database_url: str | None = None) -> Engine:
    settings = get_settings()
    url = database_url or settings.database_url
    connect_args: dict[str, bool | None] = {}
    if url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    elif "psycopg" in url:
        # Compatible with Supabase PgBouncer transaction/session poolers
        connect_args["prepare_threshold"] = None

    engine = create_engine(
        url,
        pool_pre_ping=True,
        future=True,
        connect_args=connect_args,
    )
    if url.startswith("sqlite"):
        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()
    elif url.startswith("postgresql"):
        @event.listens_for(engine, "begin")
        def _set_postgres_search_path(connection):
            # A rollback can discard SET issued at first connect. Keep PostGIS
            # visible for every transaction, including reused pool connections.
            connection.exec_driver_sql("SET LOCAL search_path TO public, extensions")
    return engine


engine = build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
