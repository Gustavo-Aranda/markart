from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.households.models import Perfil
from app.modules.lists import service
from app.modules.lists.models import StatusLista
from app.modules.lists.schemas import (
    CategoriaResponse,
    ListaCompleteRequest,
    ListaCompleteResponse,
    ListaCreate,
    ListaDuplicateRequest,
    ListaResponse,
    ListaStartRequest,
    ListaUpdate,
    UltimaConcluidaFaltantesResponse,
    UnidadeMedidaResponse,
)

router = APIRouter(tags=["Lists"])


@router.get("/categories", response_model=list[CategoriaResponse])
async def list_categories(
    _current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[CategoriaResponse]:
    """Lista todas as categorias/corredores ordenadas."""
    return await service.list_categories(db)


@router.get("/units", response_model=list[UnidadeMedidaResponse])
async def list_units(
    _current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[UnidadeMedidaResponse]:
    """Lista todas as unidades de medida suportadas."""
    return await service.list_units(db)


@router.get(
    "/households/{familia_id}/lists",
    response_model=list[ListaResponse],
)
async def list_household_lists(
    familia_id: UUID,
    status_filter: StatusLista | None = Query(default=None, alias="status"),
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ListaResponse]:
    """Lista os carrinhos/listas de compras da família."""
    return await service.list_household_lists(
        db, familia_id, current_user.id, status_filter=status_filter
    )


@router.get(
    "/households/{familia_id}/lists/last-completed-missing",
    response_model=UltimaConcluidaFaltantesResponse,
)
async def get_last_completed_missing_items(
    familia_id: UUID,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UltimaConcluidaFaltantesResponse:
    """Retorna os itens não comprados da última lista concluída da família."""
    return await service.get_last_completed_missing(
        db, familia_id, current_user.id
    )


@router.post(
    "/households/{familia_id}/lists",
    response_model=ListaResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_list(
    familia_id: UUID,
    payload: ListaCreate,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ListaResponse:
    """Cria uma nova lista de compras (com ou sem data prevista)."""
    return await service.create_list(db, familia_id, current_user, payload)


@router.get("/lists/{lista_id}", response_model=ListaResponse)
async def get_list(
    lista_id: UUID,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ListaResponse:
    """Retorna os detalhes de um carrinho específico."""
    return await service.get_list_detail(db, lista_id, current_user.id)


@router.patch("/lists/{lista_id}", response_model=ListaResponse)
async def update_list(
    lista_id: UUID,
    payload: ListaUpdate,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ListaResponse:
    """Renomeia ou altera/remove a data prevista de uma lista não concluída."""
    return await service.update_list(db, lista_id, current_user.id, payload)


@router.delete("/lists/{lista_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_list(
    lista_id: UUID,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Exclui a lista de compras (permitido apenas para quem a criou - RN02)."""
    await service.delete_list(db, lista_id, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/lists/{lista_id}/duplicate",
    response_model=ListaResponse,
    status_code=status.HTTP_201_CREATED,
)
async def duplicate_list(
    lista_id: UUID,
    payload: ListaDuplicateRequest = ListaDuplicateRequest(),
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ListaResponse:
    """Duplica uma lista reaproveitando itens como não comprados (RF04)."""
    return await service.duplicate_list(db, lista_id, current_user, payload)


@router.post("/lists/{lista_id}/start", response_model=ListaResponse)
async def start_list_shopping(
    lista_id: UUID,
    payload: ListaStartRequest = ListaStartRequest(),
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ListaResponse:
    """Ativa o modo 'Ida ao Mercado' definindo os participantes da compra (RF05)."""
    return await service.start_list_shopping(
        db, lista_id, current_user.id, payload
    )


@router.post(
    "/lists/{lista_id}/complete",
    response_model=ListaCompleteResponse,
)
async def complete_list_shopping(
    lista_id: UUID,
    payload: ListaCompleteRequest = ListaCompleteRequest(),
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ListaCompleteResponse:
    """Conclui a compra e transfere ou mantém os itens não comprados (RN06)."""
    return await service.complete_list_shopping(db, lista_id, current_user, payload)
