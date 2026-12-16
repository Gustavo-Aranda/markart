from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    AppError,
    ForbiddenError,
    NotFoundError,
    ValidationDomainError,
)
from app.modules.households.service import require_membership
from app.modules.items import repository
from app.modules.items.models import Categoria, ItemLista, ProdutoFamilia
from app.modules.items.schemas import (
    AddItemResultResponse,
    ItemCheckRequest,
    ItemCreate,
    ItemResponse,
    ItemUpdate,
    ProdutoSugestaoResponse,
)
from app.modules.lists import repository as lists_repo
from app.modules.lists.models import ListaCompras, StatusLista
from app.modules.lists.service import require_list_access


def _can_edit_item(
    *, item: ItemLista, lista: ListaCompras, usuario_id: UUID
) -> bool:
    return usuario_id == lista.criado_por or item.adicionado_por == usuario_id


def _to_item_response(
    item: ItemLista,
    produto: ProdutoFamilia,
    categoria: Categoria,
    *,
    usuario_id: UUID,
    lista: ListaCompras,
) -> ItemResponse:
    return ItemResponse(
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
        pode_editar=_can_edit_item(item=item, lista=lista, usuario_id=usuario_id),
        comprado_por=item.comprado_por,
        comprado_em=item.comprado_em,
        criado_em=item.criado_em,
        atualizado_em=item.atualizado_em,
    )


async def _validate_category_and_unit(
    db: AsyncSession,
    *,
    categoria_id: int | None = None,
    unidade_codigo: str | None = None,
) -> None:
    if categoria_id is not None and not await repository.categoria_exists(
        db, categoria_id
    ):
        raise ValidationDomainError("Categoria inválida.")

    if unidade_codigo is not None and not await repository.unidade_exists(
        db, unidade_codigo
    ):
        raise ValidationDomainError("Unidade de medida inválida.")


async def list_items(
    db: AsyncSession, lista_id: UUID, usuario_id: UUID
) -> list[ItemResponse]:
    lista = await require_list_access(db, lista_id, usuario_id)
    rows = await repository.list_items_by_lista(db, lista_id)
    return [
        _to_item_response(
            item, produto, categoria, usuario_id=usuario_id, lista=lista
        )
        for item, produto, categoria in rows
    ]


async def autocomplete_products(
    db: AsyncSession, familia_id: UUID, usuario_id: UUID, query: str
) -> list[ProdutoSugestaoResponse]:
    await require_membership(db, familia_id, usuario_id)
    rows = await repository.autocomplete_produtos(db, familia_id, query)
    return [
        ProdutoSugestaoResponse(
            id=produto.id,
            nome=produto.nome,
            categoria_padrao_id=produto.categoria_padrao_id,
            categoria_padrao_nome=categoria.nome,
            unidade_padrao_codigo=produto.unidade_padrao_codigo,
        )
        for produto, categoria in rows
    ]


async def add_item(
    db: AsyncSession,
    lista_id: UUID,
    usuario_id: UUID,
    payload: ItemCreate,
) -> AddItemResultResponse:
    lista = await require_list_access(db, lista_id, usuario_id)
    if lista.status == StatusLista.CONCLUIDA:
        raise AppError(
            "Listas concluídas são somente leitura e não aceitam novos itens.",
            code="list_completed_readonly",
        )

    await _validate_category_and_unit(
        db,
        categoria_id=payload.categoria_id,
        unidade_codigo=payload.unidade_codigo,
    )

    default_cat_id = payload.categoria_id or await repository.get_default_category_id(
        db
    )
    default_unit = payload.unidade_codigo or "un"

    produto = await repository.get_or_create_produto(
        db,
        familia_id=lista.familia_id,
        nome=payload.nome,
        default_category_id=default_cat_id,
        default_unit_code=default_unit,
        criado_por=usuario_id,
    )

    # RN05: se o produto já existe na lista e ainda não foi comprado, soma sem bloquear
    if not payload.forcar_novo:
        existing = await repository.find_unpurchased_item(
            db, lista_id, produto.id
        )
        if existing is not None:
            qtd_anterior = float(existing.quantidade)
            existing.quantidade = existing.quantidade + payload.quantidade
            if payload.observacao and not existing.observacao:
                existing.observacao = payload.observacao
            await repository.save_changes(db)
            cat_obj = await repository.get_categoria_by_id(db, existing.categoria_id)
            if cat_obj is None:
                raise NotFoundError("Categoria não encontrada.")
            return AddItemResultResponse(
                acao_aplicada="somado",
                quantidade_anterior=qtd_anterior,
                quantidade_adicionada=float(payload.quantidade),
                item=_to_item_response(
                    existing,
                    produto,
                    cat_obj,
                    usuario_id=usuario_id,
                    lista=lista,
                ),
            )

    target_category_id = payload.categoria_id or produto.categoria_padrao_id
    target_unit_code = payload.unidade_codigo or produto.unidade_padrao_codigo

    new_item = await repository.create_item(
        db,
        lista_id=lista_id,
        produto_id=produto.id,
        categoria_id=target_category_id,
        unidade_codigo=target_unit_code,
        quantidade=payload.quantidade,
        observacao=payload.observacao,
        adicionado_por=usuario_id,
    )
    cat_obj = await repository.get_categoria_by_id(db, new_item.categoria_id)
    if cat_obj is None:
        raise NotFoundError("Categoria não encontrada.")
    return AddItemResultResponse(
        acao_aplicada="criado",
        quantidade_anterior=None,
        quantidade_adicionada=float(payload.quantidade),
        item=_to_item_response(
            new_item, produto, cat_obj, usuario_id=usuario_id, lista=lista
        ),
    )


async def update_item(
    db: AsyncSession,
    item_id: UUID,
    usuario_id: UUID,
    payload: ItemUpdate,
) -> ItemResponse:
    item = await repository.get_item_by_id(db, item_id)
    if item is None:
        raise NotFoundError("Item não encontrado.")

    lista = await require_list_access(db, item.lista_id, usuario_id)
    if lista.status == StatusLista.CONCLUIDA:
        raise AppError(
            "Listas concluídas são somente leitura.",
            code="list_completed_readonly",
        )
    if not _can_edit_item(item=item, lista=lista, usuario_id=usuario_id):
        raise ForbiddenError(
            "Apenas quem criou a lista ou quem adicionou este item pode editá-lo."
        )

    await _validate_category_and_unit(
        db,
        categoria_id=payload.categoria_id,
        unidade_codigo=payload.unidade_codigo,
    )

    if "quantidade" in payload.model_fields_set:
        if payload.quantidade is None:
            raise ValidationDomainError("A quantidade não pode ser nula.")
        item.quantidade = payload.quantidade

    if "unidade_codigo" in payload.model_fields_set:
        if payload.unidade_codigo is None:
            raise ValidationDomainError("A unidade não pode ser nula.")
        item.unidade_codigo = payload.unidade_codigo

    if "categoria_id" in payload.model_fields_set:
        if payload.categoria_id is None:
            raise ValidationDomainError("A categoria não pode ser nula.")
        item.categoria_id = payload.categoria_id

    if "observacao" in payload.model_fields_set:
        item.observacao = payload.observacao

    if "nome" in payload.model_fields_set:
        if payload.nome is None:
            raise ValidationDomainError("O nome do item não pode ser nulo.")
        target_produto = await repository.get_or_create_produto(
            db,
            familia_id=lista.familia_id,
            nome=payload.nome,
            default_category_id=item.categoria_id,
            default_unit_code=item.unidade_codigo,
            criado_por=usuario_id,
        )
        item.produto_id = target_produto.id

    # Atualiza padrões do catálogo familiar para melhorar sugestões futuras (RF08)
    produto = await repository.get_produto_by_id(db, item.produto_id)
    if produto is not None:
        if "categoria_id" in payload.model_fields_set:
            produto.categoria_padrao_id = item.categoria_id
        if "unidade_codigo" in payload.model_fields_set:
            produto.unidade_padrao_codigo = item.unidade_codigo

    await repository.save_changes(db)
    details = await repository.get_item_with_details(db, item.id)
    if details is None:
        raise NotFoundError("Item não encontrado após atualização.")
    item_obj, prod_obj, cat_obj = details
    return _to_item_response(
        item_obj, prod_obj, cat_obj, usuario_id=usuario_id, lista=lista
    )


async def delete_item(
    db: AsyncSession,
    item_id: UUID,
    usuario_id: UUID,
) -> None:
    item = await repository.get_item_by_id(db, item_id)
    if item is None:
        raise NotFoundError("Item não encontrado.")

    lista = await require_list_access(db, item.lista_id, usuario_id)
    if lista.status == StatusLista.CONCLUIDA:
        raise AppError(
            "Listas concluídas são somente leitura.",
            code="list_completed_readonly",
        )
    if not _can_edit_item(item=item, lista=lista, usuario_id=usuario_id):
        raise ForbiddenError(
            "Apenas quem criou a lista ou quem adicionou este item pode removê-lo."
        )

    await repository.delete_item(db, item)


async def check_item(
    db: AsyncSession,
    item_id: UUID,
    usuario_id: UUID,
    payload: ItemCheckRequest,
) -> ItemResponse:
    item = await repository.get_item_by_id(db, item_id)
    if item is None:
        raise NotFoundError("Item não encontrado.")

    lista = await require_list_access(db, item.lista_id, usuario_id)
    if lista.status == StatusLista.CONCLUIDA:
        raise AppError(
            "Listas concluídas são somente leitura.",
            code="list_completed_readonly",
        )
    if lista.status != StatusLista.EM_ANDAMENTO:
        raise AppError(
            "Inicie o modo 'Ida ao Mercado' antes de marcar itens como comprados.",
            code="list_not_in_progress",
        )
    if not await lists_repo.is_shopping_participant(db, lista.id, usuario_id):
        raise ForbiddenError(
            "Apenas quem iniciou a Ida ao Mercado ou foi selecionado para comprar junto pode marcar itens."
        )

    # RN07: endpoint idempotente com estado explícito (preserva primeiro comprador se já true)
    if payload.comprado:
        if not item.comprado:
            item.comprado = True
            item.comprado_por = usuario_id
            item.comprado_em = datetime.now(UTC)
            await repository.save_changes(db)
    else:
        if item.comprado:
            item.comprado = False
            item.comprado_por = None
            item.comprado_em = None
            await repository.save_changes(db)

    produto = await repository.get_produto_by_id(db, item.produto_id)
    cat_obj = await repository.get_categoria_by_id(db, item.categoria_id)
    if produto is None or cat_obj is None:
        details = await repository.get_item_with_details(db, item.id)
        if details is None:
            raise NotFoundError("Item não encontrado.")
        item_obj, prod_obj, cat_fallback = details
        return _to_item_response(
            item_obj,
            prod_obj,
            cat_fallback,
            usuario_id=usuario_id,
            lista=lista,
        )

    return _to_item_response(
        item, produto, cat_obj, usuario_id=usuario_id, lista=lista
    )
