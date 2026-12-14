from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import and_, func, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.items.models import (
    Categoria,
    ItemLista,
    ProdutoFamilia,
    UnidadeMedida,
)

# Cache em memória para tabelas de domínio estáticas do MVP (evita RTTs repetidos)
_categorias_cache: dict[int, Categoria] | None = None
_default_category_id_cache: int | None = None
_unidades_cache: set[str] | None = None


async def _ensure_categorias_cache(db: AsyncSession) -> dict[int, Categoria]:
    global _categorias_cache, _default_category_id_cache
    if _categorias_cache is not None:
        return _categorias_cache

    result = await db.execute(select(Categoria).order_by(Categoria.ordem_corredor.asc()))
    categorias = list(result.scalars().all())
    _categorias_cache = {int(c.id): c for c in categorias}
    default_cat = next((c for c in categorias if c.slug == "outros"), None)
    if default_cat is not None:
        _default_category_id_cache = int(default_cat.id)
    elif categorias:
        _default_category_id_cache = int(categorias[0].id)
    else:
        _default_category_id_cache = 7
    return _categorias_cache


async def get_default_category_id(db: AsyncSession) -> int:
    await _ensure_categorias_cache(db)
    return _default_category_id_cache if _default_category_id_cache is not None else 7


async def get_categoria_by_id(
    db: AsyncSession, categoria_id: int
) -> Categoria | None:
    cache = await _ensure_categorias_cache(db)
    return cache.get(categoria_id)


async def categoria_exists(db: AsyncSession, categoria_id: int) -> bool:
    cache = await _ensure_categorias_cache(db)
    return categoria_id in cache


async def unidade_exists(db: AsyncSession, codigo: str) -> bool:
    global _unidades_cache
    if _unidades_cache is None:
        result = await db.execute(select(UnidadeMedida.codigo))
        _unidades_cache = set(result.scalars().all())
    return codigo in _unidades_cache


async def autocomplete_produtos(
    db: AsyncSession,
    familia_id: UUID,
    query: str,
    limit: int = 8,
) -> list[tuple[ProdutoFamilia, Categoria]]:
    normalized = " ".join(query.split()).lower()
    if not normalized:
        return []

    stmt = (
        select(ProdutoFamilia, Categoria)
        .join(Categoria, Categoria.id == ProdutoFamilia.categoria_padrao_id)
        .where(
            and_(
                ProdutoFamilia.familia_id == familia_id,
                func.lower(ProdutoFamilia.nome).contains(normalized),
            )
        )
        .order_by(
            func.lower(ProdutoFamilia.nome).startswith(normalized).desc(),
            func.length(ProdutoFamilia.nome).asc(),
            ProdutoFamilia.nome.asc(),
        )
        .limit(limit)
    )
    result = await db.execute(stmt)
    return list(result.tuples().all())


async def get_or_create_produto(
    db: AsyncSession,
    *,
    familia_id: UUID,
    nome: str,
    default_category_id: int,
    default_unit_code: str,
    criado_por: UUID,
) -> ProdutoFamilia:
    """Resolve ou cria produto em 1 único round-trip atômico no PostgreSQL."""
    stmt = (
        pg_insert(ProdutoFamilia)
        .values(
            id=uuid4(),
            familia_id=familia_id,
            nome=nome,
            categoria_padrao_id=default_category_id,
            unidade_padrao_codigo=default_unit_code,
            criado_por=criado_por,
        )
        .on_conflict_do_update(
            index_elements=[
                ProdutoFamilia.familia_id,
                text("lower(btrim(nome))"),
            ],
            set_={"atualizado_em": ProdutoFamilia.atualizado_em},
        )
        .returning(ProdutoFamilia)
    )
    result = await db.execute(stmt)
    return result.scalar_one()


async def get_produto_by_id(
    db: AsyncSession, produto_id: UUID
) -> ProdutoFamilia | None:
    return await db.get(ProdutoFamilia, produto_id)


async def list_items_by_lista(
    db: AsyncSession, lista_id: UUID
) -> list[tuple[ItemLista, ProdutoFamilia, Categoria]]:
    stmt = (
        select(ItemLista, ProdutoFamilia, Categoria)
        .join(ProdutoFamilia, ProdutoFamilia.id == ItemLista.produto_id)
        .join(Categoria, Categoria.id == ItemLista.categoria_id)
        .where(ItemLista.lista_id == lista_id)
        .order_by(
            ItemLista.comprado.asc(),
            Categoria.ordem_corredor.asc(),
            ItemLista.ordem_insercao.asc(),
            ItemLista.criado_em.asc(),
        )
    )
    result = await db.execute(stmt)
    return list(result.tuples().all())


async def get_item_by_id(db: AsyncSession, item_id: UUID) -> ItemLista | None:
    return await db.get(ItemLista, item_id)


async def get_item_with_details(
    db: AsyncSession, item_id: UUID
) -> tuple[ItemLista, ProdutoFamilia, Categoria] | None:
    stmt = (
        select(ItemLista, ProdutoFamilia, Categoria)
        .join(ProdutoFamilia, ProdutoFamilia.id == ItemLista.produto_id)
        .join(Categoria, Categoria.id == ItemLista.categoria_id)
        .where(ItemLista.id == item_id)
    )
    result = await db.execute(stmt)
    return result.tuples().first()


async def find_unpurchased_item(
    db: AsyncSession, lista_id: UUID, produto_id: UUID
) -> ItemLista | None:
    stmt = (
        select(ItemLista)
        .where(
            and_(
                ItemLista.lista_id == lista_id,
                ItemLista.produto_id == produto_id,
                ItemLista.comprado.is_(False),
            )
        )
        .order_by(ItemLista.ordem_insercao.asc())
        .limit(1)
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def create_item(
    db: AsyncSession,
    *,
    lista_id: UUID,
    produto_id: UUID,
    categoria_id: int,
    unidade_codigo: str,
    quantidade: Decimal,
    observacao: str | None,
    adicionado_por: UUID,
) -> ItemLista:
    """Insere item calculando ordem_insercao inline em 1 round-trip + commit."""
    next_ordem_subquery = (
        select(func.coalesce(func.max(ItemLista.ordem_insercao), -1) + 1)
        .where(ItemLista.lista_id == lista_id)
        .scalar_subquery()
    )

    stmt = (
        pg_insert(ItemLista)
        .values(
            id=uuid4(),
            lista_id=lista_id,
            produto_id=produto_id,
            categoria_id=categoria_id,
            unidade_codigo=unidade_codigo,
            quantidade=quantidade,
            observacao=observacao,
            comprado=False,
            ordem_insercao=next_ordem_subquery,
            adicionado_por=adicionado_por,
        )
        .returning(ItemLista)
    )
    result = await db.execute(stmt)
    item = result.scalar_one()
    await db.commit()
    return item


async def save_changes(db: AsyncSession) -> None:
    await db.commit()


async def delete_item(db: AsyncSession, item: ItemLista) -> None:
    await db.delete(item)
    await db.commit()
