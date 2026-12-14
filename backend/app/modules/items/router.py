from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.households.models import Perfil
from app.modules.items import service
from app.modules.items.schemas import (
    AddItemResultResponse,
    ItemCheckRequest,
    ItemCreate,
    ItemResponse,
    ItemUpdate,
    ProdutoSugestaoResponse,
)

router = APIRouter(tags=["Items"])


@router.get("/lists/{lista_id}/items", response_model=list[ItemResponse])
async def list_items(
    lista_id: UUID,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ItemResponse]:
    """Lista os itens do carrinho com categoria e ordem de inserção."""
    return await service.list_items(db, lista_id, current_user.id)


@router.get(
    "/households/{familia_id}/products/autocomplete",
    response_model=list[ProdutoSugestaoResponse],
)
async def autocomplete_products(
    familia_id: UUID,
    q: str = Query(..., min_length=1, max_length=120),
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ProdutoSugestaoResponse]:
    """Sugere produtos já utilizados pela família conforme o usuário digita (RF08)."""
    return await service.autocomplete_products(db, familia_id, current_user.id, q)


@router.post(
    "/lists/{lista_id}/items",
    response_model=AddItemResultResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_item(
    lista_id: UUID,
    payload: ItemCreate,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AddItemResultResponse:
    """Adição rápida de item; soma automaticamente se já existir não comprado (RN05)."""
    return await service.add_item(db, lista_id, current_user.id, payload)


@router.patch("/items/{item_id}", response_model=ItemResponse)
async def update_item(
    item_id: UUID,
    payload: ItemUpdate,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ItemResponse:
    """Atualiza quantidade, unidade, categoria, observação ou nome do item (RF07)."""
    return await service.update_item(db, item_id, current_user.id, payload)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(
    item_id: UUID,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Exclui um item da lista (permitido a qualquer membro da família - RN02)."""
    await service.delete_item(db, item_id, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/items/{item_id}/check", response_model=ItemResponse)
async def check_item(
    item_id: UUID,
    payload: ItemCheckRequest,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ItemResponse:
    """Marca ou desmarca item como comprado de forma idempotente (RF10, RN07)."""
    return await service.check_item(db, item_id, current_user.id, payload)
