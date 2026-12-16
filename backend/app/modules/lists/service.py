from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    AppError,
    ForbiddenError,
    NotFoundError,
    ValidationDomainError,
)
from app.modules.households.models import Perfil
from app.modules.households.service import require_membership
from app.modules.items.schemas import ItemResponse
from app.modules.lists import repository
from app.modules.lists.models import ListaCompras, ParticipanteCompra, StatusLista
from app.modules.lists.schemas import (
    CategoriaResponse,
    ListaCompleteRequest,
    ListaCompleteResponse,
    ListaCreate,
    ListaDuplicateRequest,
    ListaResponse,
    ListaStartRequest,
    ListaUpdate,
    ParticipanteCompraResponse,
    UltimaConcluidaFaltantesResponse,
    UnidadeMedidaResponse,
)


def _to_lista_response(
    lista: ListaCompras,
    *,
    usuario_id: UUID,
    criado_por_nome: str,
    total_itens: int,
    itens_comprados: int,
    participantes_rows: list[tuple[ParticipanteCompra, str]] | None = None,
) -> ListaResponse:
    participantes = [
        ParticipanteCompraResponse(
            usuario_id=p.usuario_id,
            nome_exibicao=nome,
            iniciou_compra=p.iniciou_compra,
        )
        for p, nome in (participantes_rows or [])
    ]
    sou_participante = any(p.usuario_id == usuario_id for p in participantes)
    return ListaResponse(
        id=lista.id,
        familia_id=lista.familia_id,
        criado_por=lista.criado_por,
        criado_por_nome=criado_por_nome,
        sou_criador=lista.criado_por == usuario_id,
        titulo=lista.titulo,
        status=lista.status,
        data_prevista=lista.data_prevista,
        lista_origem_id=lista.lista_origem_id,
        total_itens=total_itens,
        itens_comprados=itens_comprados,
        participantes_compra=participantes,
        sou_participante_compra=sou_participante,
        iniciada_em=lista.iniciada_em,
        concluida_em=lista.concluida_em,
        criado_em=lista.criado_em,
        atualizado_em=lista.atualizado_em,
    )


async def require_list_access(
    db: AsyncSession, lista_id: UUID, usuario_id: UUID
) -> ListaCompras:
    """Guard reutilizável: valida existência da lista e pertencimento à família em 1 query."""
    row = await repository.get_lista_with_membership(db, lista_id, usuario_id)
    if row is None:
        raise NotFoundError("Lista de compras não encontrada.")

    lista, is_member = row
    if not is_member:
        raise ForbiddenError("Você não pertence a esta família.")

    return lista


async def list_categories(db: AsyncSession) -> list[CategoriaResponse]:
    categorias = await repository.list_categorias(db)
    return [CategoriaResponse.model_validate(c) for c in categorias]


async def list_units(db: AsyncSession) -> list[UnidadeMedidaResponse]:
    unidades = await repository.list_unidades(db)
    return [UnidadeMedidaResponse.model_validate(u) for u in unidades]


async def list_household_lists(
    db: AsyncSession,
    familia_id: UUID,
    usuario_id: UUID,
    status_filter: StatusLista | None = None,
) -> list[ListaResponse]:
    await require_membership(db, familia_id, usuario_id)
    rows = await repository.list_listas_by_familia(
        db, familia_id, status_filter=status_filter
    )
    lista_ids = [row[0].id for row in rows]
    participantes_map = await repository.list_participantes_by_lista_ids(
        db, lista_ids
    )
    return [
        _to_lista_response(
            lista,
            usuario_id=usuario_id,
            criado_por_nome=criado_por_nome,
            total_itens=total_itens,
            itens_comprados=itens_comprados,
            participantes_rows=participantes_map.get(lista.id, []),
        )
        for lista, criado_por_nome, total_itens, itens_comprados in rows
    ]


async def get_list_detail(
    db: AsyncSession, lista_id: UUID, usuario_id: UUID
) -> ListaResponse:
    await require_list_access(db, lista_id, usuario_id)
    row = await repository.get_lista_with_stats(db, lista_id)
    if row is None:
        raise NotFoundError("Lista de compras não encontrada.")

    lista, criado_por_nome, total_itens, itens_comprados = row
    participantes_map = await repository.list_participantes_by_lista_ids(
        db, [lista.id]
    )
    return _to_lista_response(
        lista,
        usuario_id=usuario_id,
        criado_por_nome=criado_por_nome,
        total_itens=total_itens,
        itens_comprados=itens_comprados,
        participantes_rows=participantes_map.get(lista.id, []),
    )


async def create_list(
    db: AsyncSession,
    familia_id: UUID,
    current_user: Perfil,
    payload: ListaCreate,
) -> ListaResponse:
    await require_membership(db, familia_id, current_user.id)
    lista = await repository.create_lista(
        db,
        familia_id=familia_id,
        criado_por=current_user.id,
        titulo=payload.titulo,
        data_prevista=payload.data_prevista,
    )
    moved_count = 0
    if payload.itens_faltantes_ids:
        unique_ids = list(dict.fromkeys(payload.itens_faltantes_ids))
        moved_count = await repository.move_missing_items_to_lista(
            db,
            familia_id=familia_id,
            destino_lista_id=lista.id,
            item_ids=unique_ids,
        )
    return _to_lista_response(
        lista,
        usuario_id=current_user.id,
        criado_por_nome=current_user.nome_exibicao,
        total_itens=moved_count,
        itens_comprados=0,
    )


async def update_list(
    db: AsyncSession,
    lista_id: UUID,
    usuario_id: UUID,
    payload: ListaUpdate,
) -> ListaResponse:
    lista = await require_list_access(db, lista_id, usuario_id)

    if lista.status == StatusLista.CONCLUIDA:
        raise AppError(
            "Listas concluídas são somente leitura e não podem ser editadas.",
            code="list_completed_readonly",
        )

    if "titulo" in payload.model_fields_set:
        if payload.titulo is None:
            raise ValidationDomainError("O título do carrinho não pode ser nulo.")
        lista.titulo = payload.titulo

    if "data_prevista" in payload.model_fields_set:
        lista.data_prevista = payload.data_prevista

    await repository.save_lista(db, lista)
    return await get_list_detail(db, lista.id, usuario_id)


async def delete_list(
    db: AsyncSession,
    lista_id: UUID,
    usuario_id: UUID,
) -> None:
    lista = await require_list_access(db, lista_id, usuario_id)

    # RN02: a lista de compras só pode ser deletada por quem a criou
    if lista.criado_por != usuario_id:
        raise ForbiddenError(
            "Apenas quem criou esta lista pode excluí-la."
        )

    await repository.delete_lista(db, lista)


async def duplicate_list(
    db: AsyncSession,
    lista_id: UUID,
    current_user: Perfil,
    payload: ListaDuplicateRequest,
) -> ListaResponse:
    source_lista = await require_list_access(db, lista_id, current_user.id)

    if payload.titulo is not None:
        titulo = payload.titulo
    else:
        prefix = "Cópia de "
        max_source_len = 120 - len(prefix)
        titulo = f"{prefix}{source_lista.titulo[:max_source_len]}"

    nova_lista, total_itens = await repository.duplicate_lista(
        db,
        source_lista=source_lista,
        criado_por=current_user.id,
        titulo=titulo,
        data_prevista=payload.data_prevista,
    )

    return _to_lista_response(
        nova_lista,
        usuario_id=current_user.id,
        criado_por_nome=current_user.nome_exibicao,
        total_itens=total_itens,
        itens_comprados=0,
    )


async def get_last_completed_missing(
    db: AsyncSession,
    familia_id: UUID,
    usuario_id: UUID,
) -> UltimaConcluidaFaltantesResponse:
    await require_membership(db, familia_id, usuario_id)
    result = await repository.get_last_completed_with_missing_items(db, familia_id)
    if result is None:
        return UltimaConcluidaFaltantesResponse()

    last_lista, rows = result
    if not rows:
        return UltimaConcluidaFaltantesResponse()

    itens = [
        ItemResponse(
            id=item.id,
            lista_id=item.lista_id,
            produto_id=item.produto_id,
            produto_nome=produto.nome,
            categoria_id=categoria.id,
            categoria_nome=categoria.nome,
            categoria_ordem=categoria.ordem_corredor,
            unidade_codigo=item.unidade_codigo,
            quantidade=float(item.quantidade),
            observacao=item.observacao,
            comprado=item.comprado,
            ordem_insercao=item.ordem_insercao,
            adicionado_por=item.adicionado_por,
            pode_editar=(
                usuario_id == last_lista.criado_por
                or item.adicionado_por == usuario_id
            ),
            comprado_por=item.comprado_por,
            comprado_em=item.comprado_em,
            criado_em=item.criado_em,
            atualizado_em=item.atualizado_em,
        )
        for item, produto, categoria in rows
    ]
    return UltimaConcluidaFaltantesResponse(
        lista_id=last_lista.id,
        lista_titulo=last_lista.titulo,
        concluida_em=last_lista.concluida_em,
        itens=itens,
    )


async def start_list_shopping(
    db: AsyncSession,
    lista_id: UUID,
    usuario_id: UUID,
    payload: ListaStartRequest | None = None,
) -> ListaResponse:
    lista = await require_list_access(db, lista_id, usuario_id)
    if lista.status == StatusLista.CONCLUIDA:
        raise AppError(
            "Listas concluídas não podem iniciar o modo 'Ida ao Mercado'.",
            code="list_completed_readonly",
        )

    if lista.status == StatusLista.ATIVA:
        raw_companions = payload.acompanhantes_ids if payload else []
        companion_ids = [
            uid for uid in dict.fromkeys(raw_companions) if uid != usuario_id
        ]
        if companion_ids:
            valid_ids = await repository.filter_valid_family_member_ids(
                db, lista.familia_id, companion_ids
            )
            if len(valid_ids) != len(companion_ids):
                raise ValidationDomainError(
                    "Um ou mais acompanhantes selecionados não pertencem a esta família."
                )

        await repository.start_lista_with_participants(
            db,
            lista=lista,
            started_at=datetime.now(UTC),
            starter_id=usuario_id,
            companion_ids=companion_ids,
        )

    return await get_list_detail(db, lista.id, usuario_id)


async def complete_list_shopping(
    db: AsyncSession,
    lista_id: UUID,
    current_user: Perfil,
    payload: ListaCompleteRequest,
) -> ListaCompleteResponse:
    lista = await require_list_access(db, lista_id, current_user.id)
    if lista.status == StatusLista.CONCLUIDA:
        raise AppError(
            "Esta lista já foi concluída.",
            code="list_already_completed",
        )
    if lista.status != StatusLista.EM_ANDAMENTO:
        raise AppError(
            "Inicie o modo 'Ida ao Mercado' antes de finalizar a compra.",
            code="list_not_in_progress",
        )

    if not await repository.is_shopping_participant(
        db, lista.id, current_user.id
    ):
        raise ForbiddenError(
            "Apenas quem está na Ida ao Mercado pode finalizar a compra."
        )

    destino_lista: ListaCompras | None = None
    novo_titulo: str | None = None

    if payload.acao_faltantes == "transferir":
        if payload.lista_destino_id is not None and payload.criar_nova_lista:
            raise ValidationDomainError(
                "Escolha uma lista existente ou criar nova lista, não ambos."
            )
        if payload.lista_destino_id is None and not payload.criar_nova_lista:
            raise ValidationDomainError(
                "Informe a lista de destino ou marque criar_nova_lista."
            )

        if payload.lista_destino_id is not None:
            if payload.lista_destino_id == lista.id:
                raise ValidationDomainError(
                    "A lista de destino não pode ser a própria lista."
                )
            destino_lista = await repository.get_lista_by_id(
                db, payload.lista_destino_id
            )
            if destino_lista is None or destino_lista.familia_id != lista.familia_id:
                raise NotFoundError("Lista de destino não encontrada nesta família.")
            if destino_lista.status == StatusLista.CONCLUIDA:
                raise AppError(
                    "Não é possível transferir itens para uma lista já concluída.",
                    code="destination_list_completed",
                )
        else:
            prefix = "Faltantes de "
            default_title = f"{prefix}{lista.titulo[: 120 - len(prefix)]}"
            novo_titulo = payload.novo_titulo or default_title

    _, moved_count, destino_id = await repository.complete_lista_transaction(
        db,
        lista=lista,
        concluded_at=datetime.now(UTC),
        transfer_to_lista=destino_lista,
        create_new_list_title=novo_titulo,
        criado_por=current_user.id,
    )

    detail = await get_list_detail(db, lista.id, current_user.id)
    return ListaCompleteResponse(
        lista=detail,
        itens_transferidos=moved_count,
        lista_destino_id=destino_id,
    )
