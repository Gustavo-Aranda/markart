import secrets
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, ForbiddenError, NotFoundError
from app.modules.households import repository
from app.modules.households.models import Familia
from app.modules.households.schemas import (
    ConviteCreate,
    ConviteResponse,
    FamiliaCreate,
    FamiliaResponse,
    JoinFamiliaRequest,
    JoinFamiliaResponse,
    MembroResponse,
)

# Alfabeto sem caracteres ambíguos (0, O, 1, I) para digitação fácil no celular
_INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_INVITE_CODE_LENGTH = 8
_MAX_CODE_ATTEMPTS = 5


def _to_familia_response(familia: Familia, usuario_id: UUID) -> FamiliaResponse:
    return FamiliaResponse(
        id=familia.id,
        nome=familia.nome,
        criado_por=familia.criado_por,
        sou_criador=familia.criado_por == usuario_id,
        criado_em=familia.criado_em,
        atualizado_em=familia.atualizado_em,
    )


async def require_membership(
    db: AsyncSession, familia_id: UUID, usuario_id: UUID
) -> Familia:
    """Guard reutilizável para garantir isolamento de dados por família (RN01/RNF07)."""
    familia = await repository.get_familia_by_id(db, familia_id)
    if familia is None:
        raise NotFoundError("Família não encontrada.")

    if not await repository.is_member(db, familia_id, usuario_id):
        raise ForbiddenError("Você não pertence a esta família.")

    return familia


async def require_creator(
    db: AsyncSession, familia_id: UUID, usuario_id: UUID
) -> Familia:
    """Garante que o usuário pertence à família e é o criador dela (RN01)."""
    familia = await require_membership(db, familia_id, usuario_id)
    if familia.criado_por != usuario_id:
        raise ForbiddenError(
            "Apenas quem criou a família pode gerar ou revogar convites."
        )
    return familia


async def list_user_households(
    db: AsyncSession, usuario_id: UUID
) -> list[FamiliaResponse]:
    familias = await repository.list_familias_for_user(db, usuario_id)
    return [_to_familia_response(f, usuario_id) for f in familias]


async def create_household(
    db: AsyncSession, usuario_id: UUID, payload: FamiliaCreate
) -> FamiliaResponse:
    familia = await repository.create_familia_with_creator(
        db, nome=payload.nome, criado_por=usuario_id
    )
    return _to_familia_response(familia, usuario_id)


async def list_members(
    db: AsyncSession, familia_id: UUID, usuario_id: UUID
) -> list[MembroResponse]:
    familia = await require_membership(db, familia_id, usuario_id)
    rows = await repository.list_membros_with_perfil(db, familia.id)
    return [
        MembroResponse(
            usuario_id=perfil.id,
            nome_exibicao=perfil.nome_exibicao,
            url_avatar=perfil.url_avatar,
            entrou_em=membro.entrou_em,
            eh_criador=perfil.id == familia.criado_por,
        )
        for membro, perfil in rows
    ]


async def list_invites(
    db: AsyncSession, familia_id: UUID, usuario_id: UUID
) -> list[ConviteResponse]:
    await require_membership(db, familia_id, usuario_id)
    convites = await repository.list_active_convites(
        db, familia_id, datetime.now(UTC)
    )
    return [ConviteResponse.model_validate(c) for c in convites]


async def create_invite(
    db: AsyncSession,
    familia_id: UUID,
    usuario_id: UUID,
    payload: ConviteCreate,
) -> ConviteResponse:
    await require_creator(db, familia_id, usuario_id)

    now = datetime.now(UTC)
    expira_em = (
        now + timedelta(days=payload.expira_em_dias)
        if payload.expira_em_dias is not None
        else None
    )

    for _ in range(_MAX_CODE_ATTEMPTS):
        codigo = "".join(
            secrets.choice(_INVITE_ALPHABET) for _ in range(_INVITE_CODE_LENGTH)
        )
        try:
            convite = await repository.create_convite(
                db,
                familia_id=familia_id,
                codigo=codigo,
                criado_por=usuario_id,
                expira_em=expira_em,
            )
            return ConviteResponse.model_validate(convite)
        except IntegrityError:
            await db.rollback()

    raise AppError(
        "Não foi possível gerar um código de convite único. Tente novamente."
    )


async def revoke_invite(
    db: AsyncSession, familia_id: UUID, convite_id: UUID, usuario_id: UUID
) -> None:
    await require_creator(db, familia_id, usuario_id)
    convite = await repository.get_convite_by_id(db, convite_id, familia_id)
    if convite is None or convite.revogado_em is not None:
        raise NotFoundError("Convite não encontrado.")

    await repository.revoke_convite(db, convite, datetime.now(UTC))


async def join_by_invite(
    db: AsyncSession, usuario_id: UUID, payload: JoinFamiliaRequest
) -> JoinFamiliaResponse:
    convite = await repository.get_convite_by_code(db, payload.codigo)
    if convite is None:
        raise NotFoundError("Código de convite inválido.")

    if convite.revogado_em is not None:
        raise AppError("Este convite foi revogado.", code="invite_revoked")

    now = datetime.now(UTC)
    if convite.expira_em is not None and convite.expira_em <= now:
        raise AppError("Este convite expirou.", code="invite_expired")

    familia = await repository.get_familia_by_id(db, convite.familia_id)
    if familia is None:
        raise NotFoundError("Família associada ao convite não encontrada.")

    if await repository.is_member(db, familia.id, usuario_id):
        return JoinFamiliaResponse(
            familia=_to_familia_response(familia, usuario_id),
            ja_era_membro=True,
        )

    try:
        await repository.add_membro(
            db, familia_id=familia.id, usuario_id=usuario_id
        )
    except IntegrityError:
        await db.rollback()
        return JoinFamiliaResponse(
            familia=_to_familia_response(familia, usuario_id),
            ja_era_membro=True,
        )

    return JoinFamiliaResponse(
        familia=_to_familia_response(familia, usuario_id),
        ja_era_membro=False,
    )
