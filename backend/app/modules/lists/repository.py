from datetime import date
from uuid import UUID

from sqlalchemy import Integer, and_, case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.households.models import MembroFamilia, Perfil
from app.modules.items.models import Categoria, ItemLista, UnidadeMedida
from app.modules.lists.models import ListaCompras, StatusLista


async def list_categorias(db: AsyncSession) -> list[Categoria]:
    stmt = select(Categoria).order_by(Categoria.ordem_corredor.asc())
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def list_unidades(db: AsyncSession) -> list[UnidadeMedida]:
    stmt = select(UnidadeMedida).order_by(UnidadeMedida.codigo.asc())
    result = await db.execute(stmt)
    return list(result.scalars().all())


def _build_lista_stats_query():
    total_expr = func.count(ItemLista.id)
    comprados_expr = func.coalesce(
        func.sum(case((ItemLista.comprado.is_(True), 1), else_=0)), 0
    ).cast(Integer)

    return (
        select(
            ListaCompras,
            func.coalesce(Perfil.nome_exibicao, "Membro").label("criado_por_nome"),
            total_expr.label("total_itens"),
            comprados_expr.label("itens_comprados"),
        )
        .outerjoin(Perfil, Perfil.id == ListaCompras.criado_por)
        .outerjoin(ItemLista, ItemLista.lista_id == ListaCompras.id)
        .group_by(ListaCompras.id, Perfil.nome_exibicao)
    )


async def list_listas_by_familia(
    db: AsyncSession,
    familia_id: UUID,
    status_filter: StatusLista | None = None,
) -> list[tuple[ListaCompras, str, int, int]]:
    status_order = case(
        (ListaCompras.status == StatusLista.EM_ANDAMENTO, 1),
        (ListaCompras.status == StatusLista.ATIVA, 2),
        else_=3,
    )

    stmt = _build_lista_stats_query().where(ListaCompras.familia_id == familia_id)
    if status_filter is not None:
        stmt = stmt.where(ListaCompras.status == status_filter)

    stmt = stmt.order_by(
        status_order.asc(),
        ListaCompras.data_prevista.asc().nullslast(),
        ListaCompras.criado_em.desc(),
    )
    result = await db.execute(stmt)
    return [
        (row[0], str(row[1]), int(row[2] or 0), int(row[3] or 0))
        for row in result.all()
    ]


async def get_lista_by_id(db: AsyncSession, lista_id: UUID) -> ListaCompras | None:
    return await db.get(ListaCompras, lista_id)


async def get_lista_with_membership(
    db: AsyncSession, lista_id: UUID, usuario_id: UUID
) -> tuple[ListaCompras, bool] | None:
    stmt = (
        select(ListaCompras, MembroFamilia.usuario_id.is_not(None))
        .outerjoin(
            MembroFamilia,
            and_(
                MembroFamilia.familia_id == ListaCompras.familia_id,
                MembroFamilia.usuario_id == usuario_id,
            ),
        )
        .where(ListaCompras.id == lista_id)
    )
    result = await db.execute(stmt)
    row = result.first()
    if row is None:
        return None
    return (row[0], bool(row[1]))


async def get_lista_with_stats(
    db: AsyncSession, lista_id: UUID
) -> tuple[ListaCompras, str, int, int] | None:
    stmt = _build_lista_stats_query().where(ListaCompras.id == lista_id)
    result = await db.execute(stmt)
    row = result.first()
    if row is None:
        return None
    return (row[0], str(row[1]), int(row[2] or 0), int(row[3] or 0))


async def create_lista(
    db: AsyncSession,
    *,
    familia_id: UUID,
    criado_por: UUID,
    titulo: str,
    data_prevista: date | None,
) -> ListaCompras:
    lista = ListaCompras(
        familia_id=familia_id,
        criado_por=criado_por,
        titulo=titulo,
        status=StatusLista.ATIVA,
        data_prevista=data_prevista,
    )
    db.add(lista)
    await db.commit()
    await db.refresh(lista)
    return lista


async def save_lista(db: AsyncSession, lista: ListaCompras) -> ListaCompras:
    await db.commit()
    await db.refresh(lista)
    return lista


async def delete_lista(db: AsyncSession, lista: ListaCompras) -> None:
    await db.delete(lista)
    await db.commit()


async def duplicate_lista(
    db: AsyncSession,
    *,
    source_lista: ListaCompras,
    criado_por: UUID,
    titulo: str,
    data_prevista: date | None,
) -> tuple[ListaCompras, int]:
    nova_lista = ListaCompras(
        familia_id=source_lista.familia_id,
        criado_por=criado_por,
        titulo=titulo,
        status=StatusLista.ATIVA,
        data_prevista=data_prevista,
        lista_origem_id=source_lista.id,
    )
    db.add(nova_lista)
    await db.flush()

    itens_result = await db.execute(
        select(ItemLista)
        .where(ItemLista.lista_id == source_lista.id)
        .order_by(ItemLista.ordem_insercao.asc(), ItemLista.criado_em.asc())
    )
    source_items = list(itens_result.scalars().all())

    for item in source_items:
        db.add(
            ItemLista(
                lista_id=nova_lista.id,
                produto_id=item.produto_id,
                categoria_id=item.categoria_id,
                unidade_codigo=item.unidade_codigo,
                quantidade=item.quantidade,
                observacao=item.observacao,
                comprado=False,
                ordem_insercao=item.ordem_insercao,
                adicionado_por=criado_por,
                comprado_por=None,
                comprado_em=None,
            )
        )

    await db.commit()
    await db.refresh(nova_lista)
    return nova_lista, len(source_items)
