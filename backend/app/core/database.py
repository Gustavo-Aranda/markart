from collections.abc import AsyncGenerator

from sqlalchemy import MetaData
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase, declared_attr
from sqlalchemy.pool import NullPool

from app.core.config import settings

# Convenção de nomes determinística para constraints e índices gerados pelo Alembic
NAMING_CONVENTION = {
    "ix": "idx_%(table_name)s_%(column_0_N_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "chk_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_N_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    """Classe base declarativa para todos os modelos SQLAlchemy do domínio."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)

    @declared_attr.directive
    def __mapper_args__(cls) -> dict[str, bool]:
        # Retorna valores server_default via RETURNING na mesma query (evita MissingGreenlet em async)
        return {"eager_defaults": True}


def build_async_engine(database_url: str) -> AsyncEngine:
    """Cria engine async compatível com o Transaction Pooler do Supabase."""
    engine_kwargs: dict = {
        "echo": False,
        "connect_args": {
            # Obrigatório para PgBouncer em modo Transaction Pooling (porta 6543)
            "statement_cache_size": 0,
            "prepared_statement_cache_size": 0,
        },
    }

    if settings.environment == "production":
        engine_kwargs["poolclass"] = NullPool
    else:
        engine_kwargs["pool_pre_ping"] = True

    return create_async_engine(database_url, **engine_kwargs)


engine: AsyncEngine | None = (
    build_async_engine(settings.async_database_url)
    if settings.async_database_url
    else None
)

AsyncSessionLocal: async_sessionmaker[AsyncSession] | None = (
    async_sessionmaker(
        bind=engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )
    if engine is not None
    else None
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Dependência FastAPI que fornece uma sessão assíncrona por requisição."""
    if AsyncSessionLocal is None:
        raise RuntimeError("DATABASE_URL não configurada no ambiente.")

    async with AsyncSessionLocal() as session:
        yield session
