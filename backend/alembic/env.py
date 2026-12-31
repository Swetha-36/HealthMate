"""Alembic migration environment configured for PostgreSQL + PostGIS."""
from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool

import app.models.care_workflows  # noqa: F401  # Register Pass 5 workflow ORM models
import app.models.domain  # noqa: F401  # Register all ORM models on metadata
import app.models.extended_features  # noqa: F401  # Register extended demo feature ORM models
import app.models.newborn_screening  # noqa: F401  # Register newborn screening ORM models
import app.models.pregnancy  # noqa: F401  # Register pregnancy care ORM models on metadata
import app.models.vitals  # noqa: F401  # Register vitals readings ORM model
from alembic import context
from app.core.config import get_settings
from app.db.base import Base

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

settings = get_settings()
config.set_main_option("sqlalchemy.url", settings.database_url.replace("%", "%%"))
target_metadata = Base.metadata


def include_object(obj, name, type_, reflected, compare_to):
    # Ignore PostGIS internal metadata tables (e.g. spatial_ref_sys)
    if type_ == "table" and name in {"spatial_ref_sys", "geography_columns", "geometry_columns"}:
        return False
    return True


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            include_object=include_object,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
