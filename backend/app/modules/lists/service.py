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
from app.modules.lists import repository
from app.modules.lists.models import ListaCompras, StatusLista
from app.modules.lists.schemas import (
    CategoriaResponse,
    ListaCreate,
    ListaDuplicateRequest,
    ListaResponse,
    ListaUpdate,
    UnidadeMedidaResponse,
)


def _to_lista_response(
    lista: ListaCompras,
    *,
    usuario_id: UUID,
    criado_por_nome: str,
    total_itens: int,
    itens_comprados: int,
) -> ListaResponse:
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
    return [
        _to_lista_response(
            lista,
            usuario_id=usuario_id,
            criado_por_nome=criado_por_nome,
            total_itens=total_itens,
            itens_comprados=itens_comprados,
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
    return _to_lista_response(
        lista,
        usuario_id=usuario_id,
        criado_por_nome=criado_por_nome,
        total_itens=total_itens,
        itens_comprados=itens_comprados,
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
    return _to_lista_response(
        lista,
        usuario_id=current_user.id,
        criado_por_nome=current_user.nome_exibicao,
        total_itens=0,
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
