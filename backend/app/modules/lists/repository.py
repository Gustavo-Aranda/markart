from datetime import date, datetime
from uuid import UUID

from sqlalchemy import Integer, and_, case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.households.models import MembroFamilia, Perfil
from app.modules.items.models import (
    Categoria,
    ItemLista,
    ProdutoFamilia,
    UnidadeMedida,
)
from app.modules.lists.models import ListaCompras, ParticipanteCompra, StatusLista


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


async def is_shopping_participant(
    db: AsyncSession, lista_id: UUID, usuario_id: UUID
) -> bool:
    row = await db.get(ParticipanteCompra, (lista_id, usuario_id))
    return row is not None


async def list_participantes_by_lista_ids(
    db: AsyncSession, lista_ids: list[UUID]
) -> dict[UUID, list[tuple[ParticipanteCompra, str]]]:
    if not lista_ids:
        return {}

    stmt = (
        select(
            ParticipanteCompra,
            func.coalesce(Perfil.nome_exibicao, "Membro"),
        )
        .outerjoin(Perfil, Perfil.id == ParticipanteCompra.usuario_id)
        .where(ParticipanteCompra.lista_id.in_(lista_ids))
        .order_by(
            ParticipanteCompra.iniciou_compra.desc(),
            ParticipanteCompra.criado_em.asc(),
        )
    )
    rows = (await db.execute(stmt)).all()
    grouped: dict[UUID, list[tuple[ParticipanteCompra, str]]] = {}
    for participante, nome in rows:
        grouped.setdefault(participante.lista_id, []).append(
            (participante, str(nome))
        )
    return grouped


async def filter_valid_family_member_ids(
    db: AsyncSession, familia_id: UUID, user_ids: list[UUID]
) -> set[UUID]:
    if not user_ids:
        return set()

    stmt = select(MembroFamilia.usuario_id).where(
        and_(
            MembroFamilia.familia_id == familia_id,
            MembroFamilia.usuario_id.in_(user_ids),
        )
    )
    return set((await db.execute(stmt)).scalars().all())


async def start_lista_with_participants(
    db: AsyncSession,
    *,
    lista: ListaCompras,
    started_at: datetime,
    starter_id: UUID,
    companion_ids: list[UUID],
) -> None:
    lista.status = StatusLista.EM_ANDAMENTO
    if lista.iniciada_em is None:
        lista.iniciada_em = started_at

    db.add(
        ParticipanteCompra(
            lista_id=lista.id,
            usuario_id=starter_id,
            iniciou_compra=True,
        )
    )
    for comp_id in companion_ids:
        db.add(
            ParticipanteCompra(
                lista_id=lista.id,
                usuario_id=comp_id,
                iniciou_compra=False,
            )
        )

    await db.commit()
    await db.refresh(lista)


async def get_last_completed_with_missing_items(
    db: AsyncSession, familia_id: UUID
) -> tuple[ListaCompras, list[tuple[ItemLista, ProdutoFamilia, Categoria]]] | None:
    last_stmt = (
        select(ListaCompras)
        .where(
            and_(
                ListaCompras.familia_id == familia_id,
                ListaCompras.status == StatusLista.CONCLUIDA,
            )
        )
        .order_by(
            ListaCompras.concluida_em.desc().nullslast(),
            ListaCompras.atualizado_em.desc(),
        )
        .limit(1)
    )
    last_lista = (await db.execute(last_stmt)).scalar_one_or_none()
    if last_lista is None:
        return None

    missing_stmt = (
        select(ItemLista, ProdutoFamilia, Categoria)
        .join(ProdutoFamilia, ProdutoFamilia.id == ItemLista.produto_id)
        .join(Categoria, Categoria.id == ItemLista.categoria_id)
        .where(
            and_(
                ItemLista.lista_id == last_lista.id,
                ItemLista.comprado.is_(False),
            )
        )
        .order_by(
            Categoria.ordem_corredor.asc(),
            ItemLista.ordem_insercao.asc(),
            ItemLista.criado_em.asc(),
        )
    )
    rows = list((await db.execute(missing_stmt)).tuples().all())
    return (last_lista, rows)


async def move_missing_items_to_lista(
    db: AsyncSession,
    *,
    familia_id: UUID,
    destino_lista_id: UUID,
    item_ids: list[UUID],
) -> int:
    if not item_ids:
        return 0

    stmt = (
        select(ItemLista)
        .join(ListaCompras, ListaCompras.id == ItemLista.lista_id)
        .where(
            and_(
                ItemLista.id.in_(item_ids),
                ItemLista.comprado.is_(False),
                ListaCompras.familia_id == familia_id,
                ListaCompras.status == StatusLista.CONCLUIDA,
            )
        )
        .order_by(ItemLista.ordem_insercao.asc(), ItemLista.criado_em.asc())
    )
    items = list((await db.execute(stmt)).scalars().all())
    if not items:
        return 0

    max_order_stmt = select(
        func.coalesce(func.max(ItemLista.ordem_insercao), -1)
    ).where(ItemLista.lista_id == destino_lista_id)
    next_order = int((await db.execute(max_order_stmt)).scalar_one())

    for item in items:
        next_order += 1
        item.lista_id = destino_lista_id
        item.ordem_insercao = next_order

    await db.commit()
    return len(items)


async def complete_lista_transaction(
    db: AsyncSession,
    *,
    lista: ListaCompras,
    concluded_at: datetime,
    transfer_to_lista: ListaCompras | None = None,
    create_new_list_title: str | None = None,
    criado_por: UUID | None = None,
) -> tuple[ListaCompras, int, UUID | None]:
    destino: ListaCompras | None = transfer_to_lista

    missing_stmt = (
        select(ItemLista)
        .where(
            and_(
                ItemLista.lista_id == lista.id,
                ItemLista.comprado.is_(False),
            )
        )
        .order_by(ItemLista.ordem_insercao.asc(), ItemLista.criado_em.asc())
    )
    missing_items = list((await db.execute(missing_stmt)).scalars().all())

    moved_count = 0
    if missing_items and (destino is not None or create_new_list_title is not None):
        if destino is None and create_new_list_title is not None:
            if criado_por is None:
                criado_por = lista.criado_por
            destino = ListaCompras(
                familia_id=lista.familia_id,
                criado_por=criado_por,
                titulo=create_new_list_title,
                status=StatusLista.ATIVA,
                lista_origem_id=lista.id,
            )
            db.add(destino)
            await db.flush()

        if destino is not None:
            dest_unpurchased_stmt = select(ItemLista).where(
                and_(
                    ItemLista.lista_id == destino.id,
                    ItemLista.comprado.is_(False),
                )
            )
            dest_unpurchased = {
                i.produto_id: i
                for i in (await db.execute(dest_unpurchased_stmt)).scalars().all()
            }

            max_order_stmt = select(
                func.coalesce(func.max(ItemLista.ordem_insercao), -1)
            ).where(ItemLista.lista_id == destino.id)
            next_order = int((await db.execute(max_order_stmt)).scalar_one())

            for item in missing_items:
                existing_target = dest_unpurchased.get(item.produto_id)
                if existing_target is not None:
                    existing_target.quantidade = (
                        existing_target.quantidade + item.quantidade
                    )
                    if item.observacao and not existing_target.observacao:
                        existing_target.observacao = item.observacao
                    await db.delete(item)
                else:
                    next_order += 1
                    item.lista_id = destino.id
                    item.ordem_insercao = next_order
                    dest_unpurchased[item.produto_id] = item
                moved_count += 1

    lista.status = StatusLista.CONCLUIDA
    lista.concluida_em = concluded_at
    await db.commit()
    await db.refresh(lista)
    return (lista, moved_count, destino.id if destino is not None else None)
