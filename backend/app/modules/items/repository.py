from decimal import Decimal
from uuid import UUID

from sqlalchemy import and_, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.items.models import (
    Categoria,
    ItemLista,
    ProdutoFamilia,
    UnidadeMedida,
)


async def get_default_category_id(db: AsyncSession) -> int:
    stmt = select(Categoria.id).where(Categoria.slug == "outros").limit(1)
    cat_id = (await db.execute(stmt)).scalar_one_or_none()
    if cat_id is not None:
        return int(cat_id)

    fallback = (
        await db.execute(select(Categoria.id).order_by(Categoria.id.asc()).limit(1))
    ).scalar_one_or_none()
    return int(fallback) if fallback is not None else 7


async def categoria_exists(db: AsyncSession, categoria_id: int) -> bool:
    return (await db.get(Categoria, categoria_id)) is not None


async def unidade_exists(db: AsyncSession, codigo: str) -> bool:
    return (await db.get(UnidadeMedida, codigo)) is not None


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


async def get_produto_by_normalized_name(
    db: AsyncSession, familia_id: UUID, normalized_name: str
) -> ProdutoFamilia | None:
    stmt = select(ProdutoFamilia).where(
        and_(
            ProdutoFamilia.familia_id == familia_id,
            func.lower(func.btrim(ProdutoFamilia.nome)) == normalized_name,
        )
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_or_create_produto(
    db: AsyncSession,
    *,
    familia_id: UUID,
    nome: str,
    default_category_id: int,
    default_unit_code: str,
    criado_por: UUID,
) -> ProdutoFamilia:
    normalized = " ".join(nome.split()).lower()
    existing = await get_produto_by_normalized_name(db, familia_id, normalized)
    if existing is not None:
        return existing

    produto = ProdutoFamilia(
        familia_id=familia_id,
        nome=nome,
        categoria_padrao_id=default_category_id,
        unidade_padrao_codigo=default_unit_code,
        criado_por=criado_por,
    )
    db.add(produto)
    try:
        await db.flush()
        return produto
    except IntegrityError:
        await db.rollback()
        existing_after_race = await get_produto_by_normalized_name(
            db, familia_id, normalized
        )
        if existing_after_race is None:
            raise
        return existing_after_race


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
    row = result.tuples().first()
    return row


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


async def get_next_ordem_insercao(db: AsyncSession, lista_id: UUID) -> int:
    stmt = select(func.coalesce(func.max(ItemLista.ordem_insercao), -1) + 1).where(
        ItemLista.lista_id == lista_id
    )
    result = await db.execute(stmt)
    return int(result.scalar_one())


async def create_item(
    db: AsyncSession,
    *,
    lista_id: UUID,
    produto_id: UUID,
    categoria_id: int,
    unidade_codigo: str,
    quantidade: Decimal,
    observacao: str | None,
    ordem_insercao: int,
    adicionado_por: UUID,
) -> ItemLista:
    item = ItemLista(
        lista_id=lista_id,
        produto_id=produto_id,
        categoria_id=categoria_id,
        unidade_codigo=unidade_codigo,
        quantidade=quantidade,
        observacao=observacao,
        comprado=False,
        ordem_insercao=ordem_insercao,
        adicionado_por=adicionado_por,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return item


async def save_changes(db: AsyncSession) -> None:
    await db.commit()


async def delete_item(db: AsyncSession, item: ItemLista) -> None:
    await db.delete(item)
    await db.commit()
