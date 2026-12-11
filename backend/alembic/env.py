import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from app.core.config import settings
from app.core.database import Base

# Importar todos os modelos para que fiquem registrados no Base.metadata
from app.modules.households import models as _households_models  # noqa: F401
from app.modules.items import models as _items_models  # noqa: F401
from app.modules.lists import models as _lists_models  # noqa: F401

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def include_object(object_, name, type_, reflected, compare_to):
    """Restringe o Alembic ao schema public, ignorando schemas internos do Supabase."""
    if type_ == "table":
        return getattr(object_, "schema", None) in (None, "public")
    # Mantém a FK de perfis.id -> auth.users.id criada no Supabase sem exigir auth.users no MetaData
    if type_ == "foreign_key_constraint" and name == "perfis_id_fkey":
        return False
    return True


def get_direct_url() -> str:
    """Retorna DIRECT_URL (porta 5432) para execução segura de DDL e locks."""
    url = settings.async_direct_url
    if not url:
        raise RuntimeError(
            "DIRECT_URL (ou DATABASE_URL) não configurada para executar o Alembic."
        )
    return url


def run_migrations_offline() -> None:
    """Executa migrações no modo offline gerando apenas o SQL."""
    context.configure(
        url=get_direct_url(),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_schemas=False,
        include_object=include_object,
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        include_schemas=False,
        include_object=include_object,
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """Executa migrações em engine async apontando para DIRECT_URL."""
    configuration = config.get_section(config.config_ini_section, {})
    configuration["sqlalchemy.url"] = get_direct_url()

    connectable = async_engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
