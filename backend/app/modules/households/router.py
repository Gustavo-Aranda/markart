from uuid import UUID

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.households import service
from app.modules.households.models import Perfil
from app.modules.households.schemas import (
    ConviteCreate,
    ConviteResponse,
    FamiliaCreate,
    FamiliaResponse,
    JoinFamiliaRequest,
    JoinFamiliaResponse,
    MembroResponse,
    PerfilResponse,
)

router = APIRouter(tags=["Households"])


@router.get("/me", response_model=PerfilResponse)
async def get_my_profile(
    current_user: Perfil = Depends(get_current_user),
) -> PerfilResponse:
    """Retorna o perfil do usuário autenticado."""
    return PerfilResponse.model_validate(current_user)


@router.get("/households", response_model=list[FamiliaResponse])
async def list_households(
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[FamiliaResponse]:
    """Lista todas as famílias às quais o usuário pertence."""
    return await service.list_user_households(db, current_user.id)


@router.post(
    "/households",
    response_model=FamiliaResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_household(
    payload: FamiliaCreate,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FamiliaResponse:
    """Cria uma nova família e vincula o criador como membro."""
    return await service.create_household(db, current_user.id, payload)


@router.post("/households/join", response_model=JoinFamiliaResponse)
async def join_household(
    payload: JoinFamiliaRequest,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> JoinFamiliaResponse:
    """Ingressa em uma família usando um código de convite válido."""
    return await service.join_by_invite(db, current_user.id, payload)


@router.get(
    "/households/{familia_id}/members",
    response_model=list[MembroResponse],
)
async def list_household_members(
    familia_id: UUID,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[MembroResponse]:
    """Lista os membros pertencentes à família."""
    return await service.list_members(db, familia_id, current_user.id)


@router.get(
    "/households/{familia_id}/invites",
    response_model=list[ConviteResponse],
)
async def list_household_invites(
    familia_id: UUID,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ConviteResponse]:
    """Lista convites ativos da família."""
    return await service.list_invites(db, familia_id, current_user.id)


@router.post(
    "/households/{familia_id}/invites",
    response_model=ConviteResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_household_invite(
    familia_id: UUID,
    payload: ConviteCreate = ConviteCreate(),
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ConviteResponse:
    """Gera um novo código de convite (restrito ao criador da família)."""
    return await service.create_invite(db, familia_id, current_user.id, payload)


@router.delete(
    "/households/{familia_id}/invites/{convite_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def revoke_household_invite(
    familia_id: UUID,
    convite_id: UUID,
    current_user: Perfil = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Revoga um convite ativo da família (restrito ao criador)."""
    await service.revoke_invite(db, familia_id, convite_id, current_user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
